// Data access and formatting for the admin Analytics page: contact-button clicks
// (Firestore, via the backend) and site traffic (Vercel Web Analytics, proxied by the backend).
import { gqlClient } from '$lib/graphqlClient';

export type AnalyticsRange = '24h' | '7d' | '30d';
export type TrafficGranularity = 'hour' | 'day' | 'week' | 'month';

export const ANALYTICS_RANGE_ITEMS: { value: AnalyticsRange; label: string }[] = [
	{ value: '24h', label: 'Last 24 Hours' },
	{ value: '7d', label: 'Last 7 Days' },
	{ value: '30d', label: 'Last 30 Days' }
];

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const RANGE_MS: Record<AnalyticsRange, number> = {
	'24h': DAY_MS,
	'7d': 7 * DAY_MS,
	'30d': 30 * DAY_MS
};

export const RANGE_GRANULARITY: Record<AnalyticsRange, TrafficGranularity> = {
	'24h': 'hour',
	'7d': 'day',
	'30d': 'day'
};

export type FarmContactClicks = { farmId: string; farmName: string; clicks: number };

export type TrafficCount = { label: string; pageViews: number; visitors: number };
export type TrafficPoint = { date: string; pageViews: number; visitors: number };

export type SiteTraffic = {
	configured: boolean;
	visitors: number;
	pageViews: number;
	/** Null when the previous period is older than Vercel keeps data for. */
	previousVisitors: number | null;
	previousPageViews: number | null;
	/** Bucket size the backend used for visitorsOverTime. */
	granularity: TrafficGranularity;
	visitorsOverTime: TrafficPoint[];
	topPages: TrafficCount[];
	topRoutes: TrafficCount[];
	topReferrers: TrafficCount[];
	topCountries: TrafficCount[];
	topDevices: TrafficCount[];
	topBrowsers: TrafficCount[];
	topOperatingSystems: TrafficCount[];
};

export type ContactClickPoint = { date: string; clicks: number };

export type ContactClicksSummary = {
	farms: FarmContactClicks[];
	series: ContactClickPoint[];
	totalClicks: number;
	/** Null for "All Time", which has no earlier period to compare against. */
	previousTotalClicks: number | null;
	previousFarmsContacted: number | null;
};

const CONTACT_CLICKS_QUERY = `
	query ContactClicksByFarm($from: String, $to: String) {
		contactClicksByFarm(from: $from, to: $to) { farmId farmName clicks }
	}
`;

const CONTACT_CLICK_SERIES_QUERY = `
	query ContactClickSeries(
		$from: String
		$to: String!
		$granularity: TrafficGranularity!
		$timeZone: String
	) {
		contactClickSeries(from: $from, to: $to, granularity: $granularity, timeZone: $timeZone) {
			date
			clicks
		}
	}
`;

async function fetchClickSeries(
	from: Date,
	to: Date,
	granularity: TrafficGranularity
): Promise<ContactClickPoint[]> {
	const data = await gqlClient<{ contactClickSeries: ContactClickPoint[] }>(
		CONTACT_CLICK_SERIES_QUERY,
		// Group by the viewer's own calendar days, not UTC ones.
		{
			from: from.toISOString(),
			to: to.toISOString(),
			granularity,
			timeZone: localTimeZone()
		}
	);
	return data.contactClickSeries;
}

const COUNT_FIELDS = 'label pageViews visitors';

const SITE_TRAFFIC_QUERY = `
	query SiteTraffic($from: String!, $to: String!, $granularity: TrafficGranularity) {
		siteTraffic(from: $from, to: $to, granularity: $granularity) {
			configured
			visitors
			pageViews
			previousVisitors
			previousPageViews
			granularity
			visitorsOverTime { date pageViews visitors }
			topPages { ${COUNT_FIELDS} }
			topRoutes { ${COUNT_FIELDS} }
			topReferrers { ${COUNT_FIELDS} }
			topCountries { ${COUNT_FIELDS} }
			topDevices { ${COUNT_FIELDS} }
			topBrowsers { ${COUNT_FIELDS} }
			topOperatingSystems { ${COUNT_FIELDS} }
		}
	}
`;

async function fetchClicks(from: Date, to: Date): Promise<FarmContactClicks[]> {
	const data = await gqlClient<{ contactClicksByFarm: FarmContactClicks[] }>(CONTACT_CLICKS_QUERY, {
		from: from.toISOString(),
		to: to.toISOString()
	});
	return data.contactClicksByFarm;
}

const sumClicks = (rows: FarmContactClicks[]) => rows.reduce((sum, row) => sum + row.clicks, 0);

export async function getContactClicks(range: AnalyticsRange): Promise<ContactClicksSummary> {
	const now = new Date();
	const granularity = RANGE_GRANULARITY[range];
	const from = new Date(now.getTime() - RANGE_MS[range]);
	const previousFrom = new Date(from.getTime() - RANGE_MS[range]);
	const [farms, previous, series] = await Promise.all([
		fetchClicks(from, now),
		fetchClicks(previousFrom, from),
		fetchClickSeries(from, now, granularity)
	]);
	return {
		farms,
		series,
		totalClicks: sumClicks(farms),
		previousTotalClicks: sumClicks(previous),
		previousFarmsContacted: previous.length
	};
}

export async function getSiteTraffic(range: AnalyticsRange): Promise<SiteTraffic> {
	const now = new Date();
	const from = new Date(now.getTime() - RANGE_MS[range]).toISOString();
	const data = await gqlClient<{ siteTraffic: SiteTraffic }>(SITE_TRAFFIC_QUERY, {
		from,
		to: now.toISOString(),
		granularity: RANGE_GRANULARITY[range]
	});
	return data.siteTraffic;
}

// ---- Formatting -------------------------------------------------------------------------

const fullFormat = new Intl.NumberFormat('en-US');
const compactFormat = new Intl.NumberFormat('en-US', {
	notation: 'compact',
	maximumFractionDigits: 1
});

export const formatCount = (n: number) => fullFormat.format(n);
/** 5.4K-style numbers, as Vercel uses in its breakdown lists and axes. */
export const formatCompact = (n: number) => compactFormat.format(n);

/** Percent change vs the previous period, or null when there's nothing to compare to. */
export function percentChange(current: number, previous: number | null): number | null {
	if (previous === null || previous === 0) return null;
	return Math.round(((current - previous) / previous) * 100);
}

/** The browser's IANA time zone, e.g. "America/Toronto". */
export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Label for a chart bucket. Day/week/month labels use `timeZone`, the zone the buckets
 * were cut in: the viewer's own for contact clicks, UTC for Vercel (which only does UTC).
 * Hours are shown in local time either way.
 */
export function formatBucket(
	iso: string,
	granularity: TrafficGranularity,
	timeZone?: string
): string {
	const date = new Date(iso);
	if (granularity === 'hour') {
		return date.toLocaleTimeString('en-US', { hour: 'numeric' });
	}
	if (granularity === 'month') {
		return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone });
	}
	return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone });
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** "US" -> "🇺🇸 United States". Falls back to the raw value for anything unexpected. */
export function countryLabel(code: string): string {
	if (!/^[A-Za-z]{2}$/.test(code)) return code;
	const upper = code.toUpperCase();
	const flag = String.fromCodePoint(...[...upper].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
	let name = upper;
	try {
		name = regionNames.of(upper) ?? upper;
	} catch {
		// keep the code
	}
	return `${flag} ${name}`;
}

export const capitalize = (value: string) =>
	value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
