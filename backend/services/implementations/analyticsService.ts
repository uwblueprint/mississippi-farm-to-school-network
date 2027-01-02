import { URLSearchParams } from 'node:url';
import type { Query } from 'firebase-admin/firestore';
import { DateTime } from 'luxon';
import fetch from 'node-fetch';

import IAnalyticsService from '@/services/interfaces/analyticsService';
import {
  ContactClickPointDTO,
  FarmContactClicksDTO,
  FarmStatus,
  SiteTrafficDTO,
  TrafficCountDTO,
  TrafficGranularity,
  VisitorSurveyAnswer,
  VisitorSurveyCountDTO,
} from '@/types';
import { getErrorMessage } from '@/utilities/errorUtils';
import { Collections, getFirestore, newId } from '@/utilities/firestore';
import logger from '@/utilities/logger';

const Logger = logger(__filename);

export const DUPLICATE_CLICK_WINDOW_MS = 2 * 60_000;

const SESSION_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

type ContactClickDoc = { farmId: string; farmName: string; clickedAt: string };

/** Anonymous on purpose: no user, IP or session is stored with an answer. */
type VisitorSurveyResponseDoc = { answer: VisitorSurveyAnswer; answeredAt: string };
const VISITOR_SURVEY_ANSWERS = Object.values(VisitorSurveyAnswer);

const VERCEL_API = 'https://api.vercel.com/v1/query/web-analytics/visits';
// Vercel's Hobby plan keeps 31 days of analytics and rejects queries older than that.
const VERCEL_RETENTION_MS = 31 * 24 * 60 * 60 * 1000;
const TOP_LIST_LIMIT = 10;

type VercelRow = Record<string, unknown>;

const countsOf = (row: VercelRow) => ({
  pageViews: Number(row.pageviews ?? 0),
  visitors: Number(row.visitors ?? 0),
});

const TOP_LIST_DIMENSIONS = [
  ['topPages', 'requestPath'],
  ['topRoutes', 'route'],
  ['topReferrers', 'referrerHostname'],
  ['topCountries', 'country'],
  ['topDevices', 'deviceType'],
  ['topBrowsers', 'browserName'],
  ['topOperatingSystems', 'osName'],
] as const;

type TopLists = Record<(typeof TOP_LIST_DIMENSIONS)[number][0], TrafficCountDTO[]>;

const toTopLists = (lists: TrafficCountDTO[][]): TopLists =>
  Object.fromEntries(TOP_LIST_DIMENSIONS.map(([field], i) => [field, lists[i]])) as TopLists;

const notConfigured = (granularity: TrafficGranularity): SiteTrafficDTO => ({
  configured: false,
  visitors: 0,
  pageViews: 0,
  previousVisitors: null,
  previousPageViews: null,
  granularity,
  visitorsOverTime: [],
  ...toTopLists(TOP_LIST_DIMENSIONS.map(() => [])),
});

class AnalyticsService implements IAnalyticsService {
  private clicks() {
    return getFirestore().collection(Collections.contactClicks);
  }

  async trackContactClick(farmId: string, sessionId: string): Promise<boolean> {
    if (!farmId || !SESSION_ID_PATTERN.test(sessionId)) {
      throw new Error('Invalid contact click.');
    }

    const farmRef = getFirestore().collection(Collections.farms).doc(farmId);
    const lockRef = getFirestore()
      .collection(Collections.contactClickLocks)
      .doc(`${sessionId}_${farmId}`);

    try {
      return await getFirestore().runTransaction(async (tx) => {
        const [farmSnap, lockSnap] = await Promise.all([tx.get(farmRef), tx.get(lockRef)]);

        const farm = farmSnap.data() as
          | { farm_name: string; status: FarmStatus; is_archived?: boolean }
          | undefined;
        if (!farm || farm.status !== FarmStatus.APPROVED || farm.is_archived) {
          throw new Error('Farm not found.');
        }

        const now = new Date();
        const lastClickedAt = lockSnap.data()?.lastClickedAt as string | undefined;
        if (
          lastClickedAt &&
          now.getTime() - new Date(lastClickedAt).getTime() < DUPLICATE_CLICK_WINDOW_MS
        ) {
          return false;
        }

        const clickedAt = now.toISOString();
        const click: ContactClickDoc = { farmId, farmName: farm.farm_name, clickedAt };
        tx.set(lockRef, { lastClickedAt: clickedAt });
        tx.set(this.clicks().doc(newId()), click);
        return true;
      });
    } catch (error: unknown) {
      Logger.error(`Failed to track contact click. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async submitVisitorSurvey(answer: VisitorSurveyAnswer): Promise<void> {
    // GraphQL already rejects other values; this guards direct callers.
    if (!VISITOR_SURVEY_ANSWERS.includes(answer)) {
      throw new Error('Invalid survey answer.');
    }
    const response: VisitorSurveyResponseDoc = { answer, answeredAt: new Date().toISOString() };
    try {
      await getFirestore()
        .collection(Collections.visitorSurveyResponses)
        .doc(newId())
        .set(response);
    } catch (error: unknown) {
      Logger.error(`Failed to save survey answer. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getVisitorSurveyTotals(from: string, to: string): Promise<VisitorSurveyCountDTO[]> {
    try {
      const snapshot = await (
        getFirestore().collection(Collections.visitorSurveyResponses) as Query
      )
        .where('answeredAt', '>=', new Date(from).toISOString())
        .where('answeredAt', '<', new Date(to).toISOString())
        .get();
      const counts = new Map<string, number>();
      for (const doc of snapshot.docs) {
        const { answer } = doc.data() as VisitorSurveyResponseDoc;
        counts.set(answer, (counts.get(answer) ?? 0) + 1);
      }
      return VISITOR_SURVEY_ANSWERS.map((answer) => ({
        answer,
        responses: counts.get(answer) ?? 0,
      }));
    } catch (error: unknown) {
      Logger.error(`Failed to get survey totals. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  private async getClicks(from: string, to: string): Promise<ContactClickDoc[]> {
    const snapshot = await (this.clicks() as Query)
      .where('clickedAt', '>=', new Date(from).toISOString())
      .where('clickedAt', '<', new Date(to).toISOString())
      .get();
    return snapshot.docs.map((doc) => doc.data() as ContactClickDoc);
  }

  async getContactClickSeries(
    from: string,
    to: string,
    granularity: TrafficGranularity,
    timeZone = 'UTC'
  ): Promise<ContactClickPointDTO[]> {
    if (!DateTime.now().setZone(timeZone).isValid) {
      throw new Error('Invalid time zone.');
    }
    const bucketOf = (date: Date) =>
      DateTime.fromJSDate(date, { zone: timeZone }).startOf(granularity);

    try {
      const counts = new Map<string, number>();
      for (const click of await this.getClicks(from, to)) {
        const key = bucketOf(new Date(click.clickedAt)).toUTC().toISO()!;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }

      const series: ContactClickPointDTO[] = [];
      const end = new Date(to);
      for (
        let bucket = bucketOf(new Date(from));
        bucket.toJSDate() < end;
        bucket = bucket.plus({ [granularity]: 1 })
      ) {
        const date = bucket.toUTC().toISO()!;
        series.push({ date, clicks: counts.get(date) ?? 0 });
      }
      return series;
    } catch (error: unknown) {
      Logger.error(`Failed to get contact click series. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getContactClicksByFarm(from: string, to: string): Promise<FarmContactClicksDTO[]> {
    try {
      const byFarm = new Map<string, FarmContactClicksDTO & { lastClickedAt: string }>();
      for (const click of await this.getClicks(from, to)) {
        const entry = byFarm.get(click.farmId);
        if (!entry) {
          byFarm.set(click.farmId, { ...click, clicks: 1, lastClickedAt: click.clickedAt });
          continue;
        }
        entry.clicks += 1;
        // Show the farm's latest name if it was renamed between clicks.
        if (click.clickedAt > entry.lastClickedAt) {
          entry.farmName = click.farmName;
          entry.lastClickedAt = click.clickedAt;
        }
      }

      return [...byFarm.values()]
        .sort((a, b) => b.clicks - a.clicks || a.farmName.localeCompare(b.farmName))
        .map(({ farmId, farmName, clicks }) => ({ farmId, farmName, clicks }));
    } catch (error: unknown) {
      Logger.error(`Failed to get contact clicks. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getSiteTraffic(
    from: string,
    to: string,
    granularity: TrafficGranularity
  ): Promise<SiteTrafficDTO> {
    const token = process.env.VERCEL_ANALYTICS_TOKEN;
    const projectId = process.env.VERCEL_PROJECT_ID;
    if (!token || !projectId) {
      return notConfigured(granularity);
    }

    const since = new Date(from);
    const until = new Date(to);
    const previousSince = new Date(2 * since.getTime() - until.getTime());
    const hasPrevious = previousSince.getTime() > Date.now() - VERCEL_RETENTION_MS;

    const call = async (
      path: string,
      start: Date,
      end: Date,
      extra: Record<string, string> = {}
    ) => {
      const query = new URLSearchParams({
        projectId,
        since: start.toISOString(),
        until: end.toISOString(),
        ...extra,
      });
      if (process.env.VERCEL_TEAM_SLUG) query.set('slug', process.env.VERCEL_TEAM_SLUG);
      const res = await fetch(`${VERCEL_API}/${path}?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`Vercel analytics request failed: ${res.status} ${await res.text()}`);
      }
      return ((await res.json()) as { data: VercelRow | VercelRow[] }).data;
    };

    const rows = async (by: string, limit: number) =>
      (await call('aggregate', since, until, { by, limit: String(limit) })) as VercelRow[];

    const topList = async (dimension: string): Promise<TrafficCountDTO[]> =>
      (await rows(dimension, TOP_LIST_LIMIT))
        // Vercel adds an "Others" row past the limit; its own dashboard hides it.
        .filter((row) => row[dimension] !== 'Others')
        .map((row) => ({ label: String(row[dimension] ?? '') || '(none)', ...countsOf(row) }));

    try {
      const [totals, previous, series, lists] = await Promise.all([
        call('count', since, until),
        hasPrevious ? call('count', previousSince, since) : null,
        rows(granularity, 100),
        Promise.all(TOP_LIST_DIMENSIONS.map(([, dimension]) => topList(dimension))),
      ]);
      const current = countsOf(totals as VercelRow);
      const before = previous ? countsOf(previous as VercelRow) : null;

      return {
        configured: true,
        ...current,
        previousVisitors: before?.visitors ?? null,
        previousPageViews: before?.pageViews ?? null,
        granularity,
        visitorsOverTime: series
          .map((row) => ({ date: String(row.timestamp), ...countsOf(row) }))
          .sort((a, b) => a.date.localeCompare(b.date)),
        ...toTopLists(lists),
      };
    } catch (error: unknown) {
      Logger.error(`Failed to get site traffic. Reason = ${getErrorMessage(error)}`);
      throw new Error('Could not load site traffic from Vercel.');
    }
  }
}

export default AnalyticsService;
