import { URL } from 'node:url';
import fetch from 'node-fetch';
import { FakeFirestore } from './helpers/fakeFirestore';

jest.mock('node-fetch', () => jest.fn());
const mockFetch = fetch as unknown as jest.Mock;

let mockFirestoreInstance: FakeFirestore;

jest.mock('@/utilities/firestore', () => ({
  ...jest.requireActual('@/utilities/firestore'),
  getFirestore: () => mockFirestoreInstance,
}));

import AnalyticsService, {
  DUPLICATE_CLICK_WINDOW_MS,
} from '@/services/implementations/analyticsService';
import { FarmStatus, VisitorSurveyAnswer } from '@/types';
import { Collections } from '@/utilities/firestore';

const SESSION_A = 'session-aaaaaaaa';
const SESSION_B = 'session-bbbbbbbb';

const ALL_TIME = ['2000-01-01T00:00:00.000Z', '2100-01-01T00:00:00.000Z'] as const;

const seedFarm = async (id: string, name: string, overrides: Record<string, unknown> = {}) => {
  await mockFirestoreInstance
    .collection(Collections.farms)
    .doc(id)
    .set({ farm_name: name, status: FarmStatus.APPROVED, is_archived: false, ...overrides });
};

describe('AnalyticsService contact clicks', () => {
  let service: AnalyticsService;

  beforeEach(async () => {
    mockFirestoreInstance = new FakeFirestore();
    service = new AnalyticsService();
    jest.useFakeTimers({ now: new Date('2026-12-01T12:00:00Z') });
    await seedFarm('farm-a', 'Farm A');
    await seedFarm('farm-b', 'Farm B');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);

  test('counts clicks per farm, most clicked first', async () => {
    for (let i = 0; i < 3; i += 1) {
      expect(await service.trackContactClick('farm-a', SESSION_A)).toBe(true);
      advance(DUPLICATE_CLICK_WINDOW_MS + 1);
    }
    expect(await service.trackContactClick('farm-b', SESSION_A)).toBe(true);

    const clickDocs = await mockFirestoreInstance.collection(Collections.contactClicks).get();
    expect(clickDocs.docs).toHaveLength(4);

    expect(await service.getContactClicksByFarm(...ALL_TIME)).toEqual([
      { farmId: 'farm-a', farmName: 'Farm A', clicks: 3 },
      { farmId: 'farm-b', farmName: 'Farm B', clicks: 1 },
    ]);
  });

  test('ignores repeat clicks from the same session on the same farm within the window', async () => {
    expect(await service.trackContactClick('farm-a', SESSION_A)).toBe(true);
    advance(1_000);
    expect(await service.trackContactClick('farm-a', SESSION_A)).toBe(false);
    advance(1_000);
    expect(await service.trackContactClick('farm-a', SESSION_A)).toBe(false);

    expect(await service.trackContactClick('farm-b', SESSION_A)).toBe(true);
    expect(await service.trackContactClick('farm-a', SESSION_B)).toBe(true);

    expect(await service.getContactClicksByFarm(...ALL_TIME)).toEqual([
      { farmId: 'farm-a', farmName: 'Farm A', clicks: 2 },
      { farmId: 'farm-b', farmName: 'Farm B', clicks: 1 },
    ]);
  });

  test('filters by date range', async () => {
    await service.trackContactClick('farm-a', SESSION_A);
    advance(10 * 24 * 60 * 60 * 1000);
    await service.trackContactClick('farm-a', SESSION_A);
    await service.trackContactClick('farm-b', SESSION_A);

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    expect(await service.getContactClicksByFarm(sevenDaysAgo, ALL_TIME[1])).toEqual([
      { farmId: 'farm-a', farmName: 'Farm A', clicks: 1 },
      { farmId: 'farm-b', farmName: 'Farm B', clicks: 1 },
    ]);
    expect(await service.getContactClicksByFarm(ALL_TIME[0], sevenDaysAgo)).toEqual([
      { farmId: 'farm-a', farmName: 'Farm A', clicks: 1 },
    ]);
  });

  test('rejects farms that are not publicly visible', async () => {
    await seedFarm('farm-pending', 'Pending', { status: FarmStatus.PENDING_APPROVAL });
    await seedFarm('farm-archived', 'Archived', { is_archived: true });

    await expect(service.trackContactClick('farm-pending', SESSION_A)).rejects.toThrow();
    await expect(service.trackContactClick('farm-archived', SESSION_A)).rejects.toThrow();
    await expect(service.trackContactClick('missing', SESSION_A)).rejects.toThrow();
    expect(await service.getContactClicksByFarm(...ALL_TIME)).toEqual([]);
  });

  test('builds a zero-filled click series per day', async () => {
    await service.trackContactClick('farm-a', SESSION_A);
    await service.trackContactClick('farm-b', SESSION_A);
    advance(2 * 24 * 60 * 60 * 1000);
    await service.trackContactClick('farm-a', SESSION_A);

    expect(
      await service.getContactClickSeries(
        '2026-11-30T00:00:00.000Z',
        new Date(Date.now() + 1).toISOString(),
        'day'
      )
    ).toEqual([
      { date: '2026-11-30T00:00:00.000Z', clicks: 0 },
      { date: '2026-12-01T00:00:00.000Z', clicks: 2 },
      { date: '2026-12-02T00:00:00.000Z', clicks: 0 },
      { date: '2026-12-03T00:00:00.000Z', clicks: 1 },
    ]);
  });

  test("buckets days in the viewer's time zone", async () => {
    await service.trackContactClick('farm-a', SESSION_A);
    advance(10 * 60 * 60 * 1000);
    await service.trackContactClick('farm-b', SESSION_A);
    advance(5 * 60 * 60 * 1000); // 10 PM Dec 1 in Toronto, Dec 2 in UTC
    await service.trackContactClick('farm-a', SESSION_A);

    const to = new Date(Date.now() + 1).toISOString();
    const from = '2026-12-01T05:00:00.000Z'; // midnight in Toronto

    expect(await service.getContactClickSeries(from, to, 'day', 'America/Toronto')).toEqual([
      { date: '2026-12-01T05:00:00.000Z', clicks: 3 },
    ]);
    expect(await service.getContactClickSeries(from, to, 'day', 'UTC')).toEqual([
      { date: '2026-12-01T00:00:00.000Z', clicks: 2 },
      { date: '2026-12-02T00:00:00.000Z', clicks: 1 },
    ]);
  });

  test('rejects an unknown time zone', async () => {
    await expect(
      service.getContactClickSeries(ALL_TIME[0], ALL_TIME[1], 'day', 'Mars/Olympus')
    ).rejects.toThrow('Invalid time zone.');
  });

  test('rejects malformed session ids', async () => {
    await expect(service.trackContactClick('farm-a', 'x')).rejects.toThrow();
    await expect(service.trackContactClick('farm-a', 'bad id with spaces')).rejects.toThrow();
  });
});

describe('AnalyticsService visitor survey', () => {
  let service: AnalyticsService;
  const DAY_MS = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    mockFirestoreInstance = new FakeFirestore();
    service = new AnalyticsService();
    jest.useFakeTimers({ now: new Date('2026-12-01T12:00:00Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('saves only the answer and the time', async () => {
    await service.submitVisitorSurvey(VisitorSurveyAnswer.EDUCATOR);

    const saved = await mockFirestoreInstance.collection(Collections.visitorSurveyResponses).get();
    expect(saved.docs.map((doc) => doc.data())).toEqual([
      { answer: 'EDUCATOR', answeredAt: '2026-12-01T12:00:00.000Z' },
    ]);
  });

  test('rejects an answer that is not one of the options', async () => {
    await expect(service.submitVisitorSurvey('PARENT' as VisitorSurveyAnswer)).rejects.toThrow(
      'Invalid survey answer.'
    );
    const saved = await mockFirestoreInstance.collection(Collections.visitorSurveyResponses).get();
    expect(saved.docs).toHaveLength(0);
  });

  test('counts every option in the order asked, zeros included', async () => {
    await service.submitVisitorSurvey(VisitorSurveyAnswer.FARMER);
    await service.submitVisitorSurvey(VisitorSurveyAnswer.EDUCATOR);
    await service.submitVisitorSurvey(VisitorSurveyAnswer.FARMER);

    expect(await service.getVisitorSurveyTotals(...ALL_TIME)).toEqual([
      { answer: 'EDUCATOR', responses: 1 },
      { answer: 'FARMER', responses: 2 },
      { answer: 'CHILD_NUTRITION_PROFESSIONAL', responses: 0 },
      { answer: 'COMMUNITY_PARTNER', responses: 0 },
      { answer: 'EARLY_CHILDCARE_PROFESSIONAL', responses: 0 },
      { answer: 'OTHER', responses: 0 },
    ]);
  });

  test('filters by date range', async () => {
    await service.submitVisitorSurvey(VisitorSurveyAnswer.OTHER);
    jest.setSystemTime(Date.now() + 10 * DAY_MS);
    await service.submitVisitorSurvey(VisitorSurveyAnswer.EDUCATOR);

    const sevenDaysAgo = new Date(Date.now() - 7 * DAY_MS).toISOString();
    const countOf = async (from: string, to: string, answer: string) =>
      (await service.getVisitorSurveyTotals(from, to)).find((row) => row.answer === answer)
        ?.responses;

    expect(await countOf(sevenDaysAgo, ALL_TIME[1], 'EDUCATOR')).toBe(1);
    expect(await countOf(sevenDaysAgo, ALL_TIME[1], 'OTHER')).toBe(0);
    expect(await countOf(ALL_TIME[0], sevenDaysAgo, 'OTHER')).toBe(1);
  });
});

describe('AnalyticsService site traffic', () => {
  const env = { ...process.env };
  const WEEK = ['2026-12-01T00:00:00.000Z', '2026-12-08T00:00:00.000Z'] as const;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-08T00:00:00Z') });
    process.env.VERCEL_ANALYTICS_TOKEN = 'token';
    process.env.VERCEL_PROJECT_ID = 'prj_1';
    process.env.VERCEL_TEAM_SLUG = 'mfsn';
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env = { ...env };
  });

  test('reports not configured when Vercel credentials are missing', async () => {
    delete process.env.VERCEL_ANALYTICS_TOKEN;
    const traffic = await new AnalyticsService().getSiteTraffic(...WEEK, 'day');
    expect(traffic.configured).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('maps Vercel totals, the previous period, the series and top lists', async () => {
    mockFetch.mockImplementation(async (url: string) => {
      const { pathname, searchParams } = new URL(url);
      let data: unknown;
      if (pathname.endsWith('/count')) {
        const isCurrent = searchParams.get('since') === WEEK[0];
        data = isCurrent ? { pageviews: 120, visitors: 40 } : { pageviews: 100, visitors: 50 };
      } else {
        const by = searchParams.get('by')!;
        data =
          by === 'day'
            ? [
                { timestamp: '2026-12-02T00:00:00Z', pageviews: 70, visitors: 25 },
                { timestamp: '2026-12-01T00:00:00Z', pageviews: 50, visitors: 15 },
              ]
            : [
                { [by]: `${by}-value`, pageviews: 9, visitors: 3 },
                { [by]: 'Others', pageviews: 50, visitors: 20 },
              ];
      }
      return { ok: true, json: async () => ({ data }) };
    });

    const traffic = await new AnalyticsService().getSiteTraffic(...WEEK, 'day');

    expect(traffic).toMatchObject({
      configured: true,
      visitors: 40,
      pageViews: 120,
      previousVisitors: 50,
      previousPageViews: 100,
      visitorsOverTime: [
        { date: '2026-12-01T00:00:00Z', pageViews: 50, visitors: 15 },
        { date: '2026-12-02T00:00:00Z', pageViews: 70, visitors: 25 },
      ],
      topPages: [{ label: 'requestPath-value', pageViews: 9, visitors: 3 }],
      topOperatingSystems: [{ label: 'osName-value', pageViews: 9, visitors: 3 }],
    });

    const firstUrl = new URL(mockFetch.mock.calls[0][0]);
    expect(firstUrl.searchParams.get('slug')).toBe('mfsn');
    expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token');
    const previousCall = mockFetch.mock.calls
      .map(([url]) => new URL(url))
      .find((u) => u.pathname.endsWith('/count') && u.searchParams.get('until') === WEEK[0]);
    expect(previousCall?.searchParams.get('since')).toBe('2026-11-24T00:00:00.000Z');
  });

  test("skips the previous period when it's older than Vercel keeps data", async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });

    const traffic = await new AnalyticsService().getSiteTraffic(
      '2026-11-08T00:00:00.000Z',
      WEEK[1],
      'day'
    );

    const counts = mockFetch.mock.calls.filter(([url]) => new URL(url).pathname.endsWith('/count'));
    expect(counts).toHaveLength(1);
    expect(traffic.previousVisitors).toBeNull();
  });
});
