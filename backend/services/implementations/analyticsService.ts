import { createHash } from 'node:crypto';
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
  TrafficPointDTO,
} from '@/types';
import { getErrorMessage } from '@/utilities/errorUtils';
import { Collections, getFirestore, newId } from '@/utilities/firestore';
import logger from '@/utilities/logger';

const Logger = logger(__filename);

/** Repeat clicks on the same farm from the same session inside this window are not counted. */
export const DUPLICATE_CLICK_WINDOW_MS = 2 * 60_000;

const SESSION_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

type ContactClickDoc = {
  farmId: string;
  farmName: string;
  /** ISO timestamp from the backend clock (the client never supplies it). */
  clickedAt: string;
};

type ContactClickLockDoc = { lastClickedAt: string };

const VERCEL_API = 'https://api.vercel.com/v1/query/web-analytics/visits';
const TOP_LIST_LIMIT = 10;

type VercelRow = Record<string, unknown>;

const num = (row: VercelRow, ...keys: string[]): number => {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value !== '' && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return 0;
};

// The aggregate endpoint's metric field names aren't in Vercel's docs; the count endpoint
// documents `pageviews`/`visitors`, so prefer those and fall back to older names.
const pageViewsOf = (row: VercelRow) => num(row, 'pageviews', 'pageViews', 'total', 'count');
const visitorsOf = (row: VercelRow) => num(row, 'visitors', 'devices');

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back Vercel keeps analytics for this plan: 31 days on Hobby. Raise it after upgrading. */
const retentionDays = (): number => {
  const days = Number(process.env.VERCEL_ANALYTICS_RETENTION_DAYS);
  return Number.isFinite(days) && days > 0 ? days : 31;
};

export const TRAFFIC_GRANULARITIES: TrafficGranularity[] = ['hour', 'day', 'week', 'month'];

/**
 * Each top list on the dashboard and the Vercel dimension it breaks down by. UTM dimensions
 * are left out: Vercel only serves them on Enterprise or the Web Analytics Plus add-on.
 */
const TOP_LIST_DIMENSIONS = [
  ['topPages', 'requestPath'],
  ['topRoutes', 'route'],
  ['topReferrers', 'referrerHostname'],
  ['topCountries', 'country'],
  ['topDevices', 'deviceType'],
  ['topBrowsers', 'browserName'],
  ['topOperatingSystems', 'osName'],
] as const;

const emptyTraffic = (configured: boolean): SiteTrafficDTO => ({
  configured,
  visitors: 0,
  pageViews: 0,
  previousVisitors: null,
  previousPageViews: null,
  dataSince: new Date().toISOString(),
  granularity: 'day',
  visitorsOverTime: [],
  topPages: [],
  topRoutes: [],
  topReferrers: [],
  topCountries: [],
  topDevices: [],
  topBrowsers: [],
  topOperatingSystems: [],
});

/** True for an IANA time zone luxon understands, e.g. "America/Toronto" or "UTC". */
export const isValidTimeZone = (timeZone: string): boolean =>
  DateTime.now().setZone(timeZone).isValid;

/**
 * Start of the hour/day/week (Monday)/month containing `date`, as the calendar runs in
 * `timeZone`, so "Dec 14" means Dec 14 where the admin viewing the chart is.
 */
export function bucketStart(date: Date, granularity: TrafficGranularity, timeZone = 'UTC'): Date {
  return DateTime.fromJSDate(date, { zone: timeZone }).startOf(granularity).toJSDate();
}

function nextBucket(date: Date, granularity: TrafficGranularity, timeZone: string): Date {
  return DateTime.fromJSDate(date, { zone: timeZone })
    .plus({ [`${granularity}s`]: 1 })
    .toJSDate();
}

/** Caps the zero-filled series so a bad range can't produce a huge response. */
const MAX_SERIES_POINTS = 400;

class AnalyticsService implements IAnalyticsService {
  private clicks() {
    return getFirestore().collection(Collections.contactClicks);
  }

  private locks() {
    return getFirestore().collection(Collections.contactClickLocks);
  }

  async trackContactClick(farmId: string, sessionId: string): Promise<boolean> {
    if (!farmId || !SESSION_ID_PATTERN.test(sessionId)) {
      throw new Error('Invalid contact click.');
    }

    const farmRef = getFirestore().collection(Collections.farms).doc(farmId);
    // Hash so the lock id is fixed-length and doesn't expose the raw session id.
    const lockId = createHash('sha256').update(`${sessionId}:${farmId}`).digest('hex');
    const lockRef = this.locks().doc(lockId);

    try {
      return await getFirestore().runTransaction(async (tx) => {
        const [farmSnap, lockSnap] = await Promise.all([tx.get(farmRef), tx.get(lockRef)]);

        const farm = farmSnap.data() as
          | { farm_name: string; status: FarmStatus; is_archived?: boolean }
          | undefined;
        // Only farms visible on the public map can be contacted.
        if (!farmSnap.exists || !farm || farm.status !== FarmStatus.APPROVED || farm.is_archived) {
          throw new Error('Farm not found.');
        }

        const now = new Date();
        const lock = lockSnap.data() as ContactClickLockDoc | undefined;
        if (
          lockSnap.exists &&
          lock &&
          now.getTime() - new Date(lock.lastClickedAt).getTime() < DUPLICATE_CLICK_WINDOW_MS
        ) {
          return false;
        }

        const clickedAt = now.toISOString();
        const click: ContactClickDoc = { farmId, farmName: farm.farm_name, clickedAt };
        tx.set(lockRef, { lastClickedAt: clickedAt } satisfies ContactClickLockDoc);
        tx.set(this.clicks().doc(newId()), click);
        return true;
      });
    } catch (error: unknown) {
      Logger.error(`Failed to track contact click. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  private async getClicks(from?: string, to?: string): Promise<ContactClickDoc[]> {
    // clickedAt is an ISO string, so string comparison orders it correctly.
    let query = this.clicks() as Query;
    if (from) query = query.where('clickedAt', '>=', new Date(from).toISOString());
    if (to) query = query.where('clickedAt', '<', new Date(to).toISOString());
    const snapshot = await query.get();
    return snapshot.docs.map((doc) => doc.data() as ContactClickDoc);
  }

  async getContactClickSeries(
    from: string | undefined,
    to: string,
    granularity: TrafficGranularity,
    timeZone = 'UTC'
  ): Promise<ContactClickPointDTO[]> {
    if (!TRAFFIC_GRANULARITIES.includes(granularity)) {
      throw new Error('Invalid granularity.');
    }
    if (!isValidTimeZone(timeZone)) {
      throw new Error('Invalid time zone.');
    }
    try {
      const clicks = await this.getClicks(from, to);
      const counts = new Map<string, number>();
      for (const click of clicks) {
        const key = bucketStart(new Date(click.clickedAt), granularity, timeZone).toISOString();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }

      // Without a start date ("All Time"), the series begins at the first click.
      const firstClick = clicks.reduce<string | null>(
        (min, c) => (min === null || c.clickedAt < min ? c.clickedAt : min),
        null
      );
      const start = from ?? firstClick;
      if (!start) return [];

      // Zero-fill every bucket in the range so quiet periods show as 0, not as gaps.
      const series: ContactClickPointDTO[] = [];
      const end = new Date(to);
      for (
        let bucket = bucketStart(new Date(start), granularity, timeZone);
        bucket < end && series.length < MAX_SERIES_POINTS;
        bucket = nextBucket(bucket, granularity, timeZone)
      ) {
        const date = bucket.toISOString();
        series.push({ date, clicks: counts.get(date) ?? 0 });
      }
      return series;
    } catch (error: unknown) {
      Logger.error(`Failed to get contact click series. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getContactClicksByFarm(from?: string, to?: string): Promise<FarmContactClicksDTO[]> {
    try {
      const byFarm = new Map<string, FarmContactClicksDTO & { lastClickedAt: string }>();
      for (const click of await this.getClicks(from, to)) {
        const entry = byFarm.get(click.farmId);
        if (!entry) {
          byFarm.set(click.farmId, {
            farmId: click.farmId,
            farmName: click.farmName,
            clicks: 1,
            lastClickedAt: click.clickedAt,
          });
          continue;
        }
        entry.clicks += 1;
        // Show the farm's most recent name if it was renamed between clicks.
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
    granularity: TrafficGranularity = 'day'
  ): Promise<SiteTrafficDTO> {
    const token = process.env.VERCEL_ANALYTICS_TOKEN;
    const projectId = process.env.VERCEL_PROJECT_ID;
    if (!token || !projectId) {
      return emptyTraffic(false);
    }
    if (!TRAFFIC_GRANULARITIES.includes(granularity)) {
      throw new Error('Invalid granularity.');
    }

    const until = new Date(to);
    // Vercel refuses any query reaching past the plan's retention (31 days on Hobby), so
    // start no earlier than that. A minute's margin keeps us inside the window.
    const earliest = new Date(Date.now() - retentionDays() * DAY_MS + 60_000);
    const requestedSince = new Date(from);
    const since = requestedSince < earliest ? earliest : requestedSince;
    const clamped = since > requestedSince;
    // Monthly or weekly buckets over a clamped month would be one or two points.
    const bucket: TrafficGranularity =
      clamped && (granularity === 'month' || granularity === 'week') ? 'day' : granularity;
    // The period just before this one, same length, for the "% vs previous" badges;
    // skipped when it falls outside retention.
    const previousSince = new Date(since.getTime() - (until.getTime() - since.getTime()));
    const hasPrevious = previousSince >= earliest;

    const params = (start: Date, end: Date): URLSearchParams => {
      const result = new URLSearchParams({
        projectId,
        since: start.toISOString(),
        until: end.toISOString(),
      });
      // A team project needs the team: by id (team_...) or, more easily found, by its URL slug.
      if (process.env.VERCEL_TEAM_ID) result.set('teamId', process.env.VERCEL_TEAM_ID);
      else if (process.env.VERCEL_TEAM_SLUG) result.set('slug', process.env.VERCEL_TEAM_SLUG);
      return result;
    };

    const call = async (path: string, query: URLSearchParams) => {
      const res = await fetch(`${VERCEL_API}/${path}?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Vercel analytics request failed: ${res.status} ${text}`);
      }
      return (await res.json()) as { data: VercelRow | VercelRow[] };
    };

    const totalsOf = (body: { data: VercelRow | VercelRow[] }): VercelRow =>
      (Array.isArray(body.data) ? body.data[0] : body.data) ?? {};

    const aggregate = async (dimension: string, limit = TOP_LIST_LIMIT): Promise<VercelRow[]> => {
      const query = params(since, until);
      query.append('by', dimension);
      query.set('limit', String(limit));
      const body = await call('aggregate', query);
      return Array.isArray(body.data) ? body.data : [];
    };

    // A single breakdown failing (e.g. one Vercel gates behind a paid plan) leaves that
    // list empty instead of failing the whole traffic section.
    const topList = async (dimension: string): Promise<TrafficCountDTO[]> => {
      try {
        return (
          (await aggregate(dimension))
            // Vercel adds an "Others" row for everything past the limit; its dashboard hides it.
            .filter((row) => row[dimension] !== 'Others')
            .map((row) => ({
              label: String(row[dimension] ?? '') || '(none)',
              pageViews: pageViewsOf(row),
              visitors: visitorsOf(row),
            }))
        );
      } catch (error: unknown) {
        Logger.error(`Failed to get ${dimension} breakdown. Reason = ${getErrorMessage(error)}`);
        return [];
      }
    };

    try {
      const [count, previousCount, series, lists] = await Promise.all([
        call('count', params(since, until)),
        hasPrevious
          ? call('count', params(previousSince, since)).catch((error: unknown) => {
              Logger.error(`Failed to get previous period. Reason = ${getErrorMessage(error)}`);
              return null;
            })
          : null,
        aggregate(bucket, 100),
        Promise.all(TOP_LIST_DIMENSIONS.map(([, dimension]) => topList(dimension))),
      ]);

      const totals = totalsOf(count);
      const previous = previousCount ? totalsOf(previousCount) : null;
      const visitorsOverTime: TrafficPointDTO[] = series
        .map((row) => ({
          date: String(row.timestamp ?? ''),
          pageViews: pageViewsOf(row),
          visitors: visitorsOf(row),
        }))
        .filter((point) => point.date)
        .sort((a, b) => a.date.localeCompare(b.date));

      const top = Object.fromEntries(
        TOP_LIST_DIMENSIONS.map(([field], i) => [field, lists[i]])
      ) as Record<(typeof TOP_LIST_DIMENSIONS)[number][0], TrafficCountDTO[]>;

      return {
        configured: true,
        visitors: visitorsOf(totals),
        pageViews: pageViewsOf(totals),
        previousVisitors: previous ? visitorsOf(previous) : null,
        previousPageViews: previous ? pageViewsOf(previous) : null,
        dataSince: since.toISOString(),
        granularity: bucket,
        visitorsOverTime,
        ...top,
      };
    } catch (error: unknown) {
      Logger.error(`Failed to get site traffic. Reason = ${getErrorMessage(error)}`);
      throw new Error('Could not load site traffic from Vercel.');
    }
  }
}

export default AnalyticsService;
