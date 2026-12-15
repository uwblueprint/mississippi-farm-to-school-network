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
import { FarmStatus } from '@/types';
import { Collections } from '@/utilities/firestore';

const SESSION_A = 'session-aaaaaaaa';
const SESSION_B = 'session-bbbbbbbb';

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

    expect(await service.getContactClicksByFarm()).toEqual([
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

    // A different farm, or a different session, still counts.
    expect(await service.trackContactClick('farm-b', SESSION_A)).toBe(true);
    expect(await service.trackContactClick('farm-a', SESSION_B)).toBe(true);

    expect(await service.getContactClicksByFarm()).toEqual([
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
    expect(await service.getContactClicksByFarm(sevenDaysAgo)).toEqual([
      { farmId: 'farm-a', farmName: 'Farm A', clicks: 1 },
      { farmId: 'farm-b', farmName: 'Farm B', clicks: 1 },
    ]);
    expect(await service.getContactClicksByFarm(undefined, sevenDaysAgo)).toEqual([
      { farmId: 'farm-a', farmName: 'Farm A', clicks: 1 },
    ]);
  });

  test('rejects farms that are not publicly visible', async () => {
    await seedFarm('farm-pending', 'Pending', { status: FarmStatus.PENDING_APPROVAL });
    await seedFarm('farm-archived', 'Archived', { is_archived: true });

    await expect(service.trackContactClick('farm-pending', SESSION_A)).rejects.toThrow();
    await expect(service.trackContactClick('farm-archived', SESSION_A)).rejects.toThrow();
    await expect(service.trackContactClick('missing', SESSION_A)).rejects.toThrow();
    expect(await service.getContactClicksByFarm()).toEqual([]);
  });

  test('builds a zero-filled click series per day', async () => {
    // Now is 2026-12-01T12:00Z.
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

    // All time starts at the first click.
    const allTime = await service.getContactClickSeries(
      undefined,
      new Date(Date.now() + 1).toISOString(),
      'day'
    );
    expect(allTime[0]).toEqual({ date: '2026-12-01T00:00:00.000Z', clicks: 2 });
  });

  test("buckets days in the viewer's time zone", async () => {
    // 2026-12-01T12:00Z is 7 AM Dec 1 in Toronto; 26 hours later is 9 AM Dec 2.
    await service.trackContactClick('farm-a', SESSION_A);
    advance(10 * 60 * 60 * 1000); // 2026-12-01T22:00Z = 5 PM Dec 1 Toronto, 22:00 Dec 1 UTC
    await service.trackContactClick('farm-b', SESSION_A);
    advance(5 * 60 * 60 * 1000); // 2026-12-02T03:00Z = 10 PM Dec 1 Toronto, but Dec 2 in UTC
    await service.trackContactClick('farm-a', SESSION_A);

    const to = new Date(Date.now() + 1).toISOString();
    const from = '2026-12-01T05:00:00.000Z'; // midnight Dec 1 in Toronto

    // In Toronto all three clicks are on Dec 1 (whose midnight is 05:00Z).
    expect(await service.getContactClickSeries(from, to, 'day', 'America/Toronto')).toEqual([
      { date: '2026-12-01T05:00:00.000Z', clicks: 3 },
    ]);
    // In UTC the late one falls on Dec 2.
    expect(await service.getContactClickSeries(from, to, 'day', 'UTC')).toEqual([
      { date: '2026-12-01T00:00:00.000Z', clicks: 2 },
      { date: '2026-12-02T00:00:00.000Z', clicks: 1 },
    ]);
  });

  test('rejects an unknown time zone', async () => {
    await expect(
      service.getContactClickSeries(undefined, new Date().toISOString(), 'day', 'Mars/Olympus')
    ).rejects.toThrow('Invalid time zone.');
  });

  test('returns an empty series when there are no clicks at all', async () => {
    expect(
      await service.getContactClickSeries(
        undefined,
        new Date(Date.now() + 1).toISOString(),
        'month'
      )
    ).toEqual([]);
  });

  test('rejects malformed session ids', async () => {
    await expect(service.trackContactClick('farm-a', 'x')).rejects.toThrow();
    await expect(service.trackContactClick('farm-a', 'bad id with spaces')).rejects.toThrow();
  });
});

describe('AnalyticsService site traffic', () => {
  const env = { ...process.env };

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-08T00:00:00Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env = { ...env };
  });

  test('reports not configured when Vercel credentials are missing', async () => {
    delete process.env.VERCEL_ANALYTICS_TOKEN;
    const traffic = await new AnalyticsService().getSiteTraffic(
      '2026-12-01T00:00:00Z',
      '2026-12-08T00:00:00Z'
    );
    expect(traffic.configured).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('maps Vercel totals, the previous period, the series and top lists', async () => {
    process.env.VERCEL_ANALYTICS_TOKEN = 'token';
    process.env.VERCEL_PROJECT_ID = 'prj_1';
    process.env.VERCEL_TEAM_ID = 'team_1';

    mockFetch.mockImplementation(async (url: string) => {
      const { pathname, searchParams } = new URL(url);
      let data: unknown;
      if (pathname.endsWith('/count')) {
        const isCurrent = searchParams.get('since') === '2026-12-01T00:00:00.000Z';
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

    const traffic = await new AnalyticsService().getSiteTraffic(
      '2026-12-01T00:00:00Z',
      '2026-12-08T00:00:00Z',
      'day'
    );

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
    expect(firstUrl.searchParams.get('teamId')).toBe('team_1');
    expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token');
    // The previous period is the 7 days right before the requested range.
    const previousCall = mockFetch.mock.calls
      .map(([url]) => new URL(url))
      .find(
        (u) =>
          u.pathname.endsWith('/count') &&
          u.searchParams.get('until') === '2026-12-01T00:00:00.000Z'
      );
    expect(previousCall?.searchParams.get('since')).toBe('2026-11-24T00:00:00.000Z');
  });

  test('a breakdown Vercel refuses comes back empty without failing the rest', async () => {
    process.env.VERCEL_ANALYTICS_TOKEN = 'token';
    process.env.VERCEL_PROJECT_ID = 'prj_1';
    mockFetch.mockImplementation(async (url: string) => {
      const { pathname, searchParams } = new URL(url);
      if (searchParams.get('by') === 'country') {
        return { ok: false, status: 402, text: async () => 'payment_required' };
      }
      const data = pathname.endsWith('/count')
        ? { pageviews: 10, visitors: 5 }
        : [{ [searchParams.get('by')!]: 'x', pageviews: 1, visitors: 1 }];
      return { ok: true, json: async () => ({ data }) };
    });

    const traffic = await new AnalyticsService().getSiteTraffic(
      '2026-12-01T00:00:00Z',
      '2026-12-08T00:00:00Z'
    );
    expect(traffic.visitors).toBe(5);
    expect(traffic.topCountries).toEqual([]);
    expect(traffic.topPages).toHaveLength(1);
  });

  test("stays inside the plan's retention and skips the previous period beyond it", async () => {
    process.env.VERCEL_ANALYTICS_TOKEN = 'token';
    process.env.VERCEL_PROJECT_ID = 'prj_1';
    delete process.env.VERCEL_ANALYTICS_RETENTION_DAYS; // Hobby default: 31 days
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: { visitors: 1 } }) });

    // Ask for 12 months by month.
    const traffic = await new AnalyticsService().getSiteTraffic(
      '2025-12-08T00:00:00Z',
      '2026-12-08T00:00:00Z',
      'month'
    );

    const urls = mockFetch.mock.calls.map(([url]) => new URL(url));
    const earliest = Date.parse('2026-12-08T00:00:00Z') - 31 * 24 * 60 * 60 * 1000;
    for (const url of urls) {
      expect(Date.parse(url.searchParams.get('since')!)).toBeGreaterThanOrEqual(earliest);
    }
    // Only the current period's count: the previous one would be outside retention.
    expect(urls.filter((u) => u.pathname.endsWith('/count'))).toHaveLength(1);
    expect(traffic.previousVisitors).toBeNull();
    expect(traffic.granularity).toBe('day');
    expect(Date.parse(traffic.dataSince)).toBeGreaterThan(Date.parse('2025-12-08T00:00:00Z'));
  });

  test('identifies the team by slug when no team id is set', async () => {
    process.env.VERCEL_ANALYTICS_TOKEN = 'token';
    process.env.VERCEL_PROJECT_ID = 'prj_1';
    delete process.env.VERCEL_TEAM_ID;
    process.env.VERCEL_TEAM_SLUG = 'mfsn';
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });

    await new AnalyticsService().getSiteTraffic('2026-12-01T00:00:00Z', '2026-12-08T00:00:00Z');

    const url = new URL(mockFetch.mock.calls[0][0]);
    expect(url.searchParams.get('slug')).toBe('mfsn');
    expect(url.searchParams.has('teamId')).toBe(false);
  });

  test('rejects an unknown granularity', async () => {
    process.env.VERCEL_ANALYTICS_TOKEN = 'token';
    process.env.VERCEL_PROJECT_ID = 'prj_1';
    await expect(
      new AnalyticsService().getSiteTraffic(
        '2026-12-01T00:00:00Z',
        '2026-12-08T00:00:00Z',
        'decade' as never
      )
    ).rejects.toThrow();
  });
});
