import { gqlClient } from '$lib/graphqlClient';
import type { VisitorSurveyAnswer } from '$lib/utils/visitor-survey';

export type AnalyticsRange = '24h' | '7d' | '30d';
export type TrafficGranularity = 'hour' | 'day';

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
	previousVisitors: number | null;
	previousPageViews: number | null;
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
	previousTotalClicks: number | null;
	previousFarmsContacted: number | null;
};

const CONTACT_CLICKS_QUERY = `
	query ContactClicksByFarm($from: String!, $to: String!) {
		contactClicksByFarm(from: $from, to: $to) { farmId farmName clicks }
	}
`;

const CONTACT_CLICK_SERIES_QUERY = `
	query ContactClickSeries(
		$from: String!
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
	query SiteTraffic($from: String!, $to: String!, $granularity: TrafficGranularity!) {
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

/** Answers per option, in the order the survey asks them, zeros included. */
export type VisitorSurveyCount = { answer: VisitorSurveyAnswer; responses: number };

const VISITOR_SURVEY_TOTALS_QUERY = `
	query VisitorSurveyTotals($from: String!, $to: String!) {
		visitorSurveyTotals(from: $from, to: $to) { answer responses }
	}
`;

export async function getVisitorSurveyTotals(range: AnalyticsRange): Promise<VisitorSurveyCount[]> {
	const now = new Date();
	const from = new Date(now.getTime() - RANGE_MS[range]).toISOString();
	const data = await gqlClient<{ visitorSurveyTotals: VisitorSurveyCount[] }>(
		VISITOR_SURVEY_TOTALS_QUERY,
		{ from, to: now.toISOString() }
	);
	return data.visitorSurveyTotals;
}

const fullFormat = new Intl.NumberFormat('en-US');
const compactFormat = new Intl.NumberFormat('en-US', {
	notation: 'compact',
	maximumFractionDigits: 1
});

export const formatCount = (n: number) => fullFormat.format(n);
export const formatCompact = (n: number) => compactFormat.format(n);

export function percentChange(current: number, previous: number | null): number | null {
	if (previous === null || previous === 0) return null;
	return Math.round(((current - previous) / previous) * 100);
}

export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Day labels use the zone the buckets were cut in (UTC for Vercel, which only does UTC).
export function formatBucket(
	iso: string,
	granularity: TrafficGranularity,
	timeZone?: string
): string {
	const date = new Date(iso);
	if (granularity === 'hour') {
		return date.toLocaleTimeString('en-US', { hour: 'numeric' });
	}
	return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone });
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

export function countryLabel(code: string): string {
	if (!/^[A-Za-z]{2}$/.test(code)) return code;
	const upper = code.toUpperCase();
	const flag = String.fromCodePoint(...[...upper].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
	try {
		return `${flag} ${regionNames.of(upper) ?? upper}`;
	} catch {
		return `${flag} ${upper}`;
	}
}

export const capitalize = (value: string) =>
	value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
