<script lang="ts">
	import Spinner from '$lib/components/Spinner.svelte';
	import BreakdownPanel, {
		type BreakdownRow
	} from '$lib/components/admin/analytics/BreakdownPanel.svelte';
	import MetricCard, { type Metric } from '$lib/components/admin/analytics/MetricCard.svelte';
	import SortDropdown from '$lib/components/SortDropdown.svelte';
	import TimeSeriesChart from '$lib/components/admin/analytics/TimeSeriesChart.svelte';
	import {
		ANALYTICS_RANGE_ITEMS,
		RANGE_GRANULARITY,
		capitalize,
		countryLabel,
		formatCount,
		getContactClicks,
		getSiteTraffic,
		getVisitorSurveyTotals,
		percentChange,
		type AnalyticsRange,
		type ContactClicksSummary,
		type SiteTraffic,
		type TrafficCount,
		type VisitorSurveyCount
	} from '$lib/utils/analytics';
	import { VISITOR_SURVEY_OPTIONS, VISITOR_SURVEY_QUESTION } from '$lib/utils/visitor-survey';

	let range = $state<AnalyticsRange>('7d');

	let clicks = $state<ContactClicksSummary | null>(null);
	let clicksLoading = $state(true);
	let clicksError = $state<string | null>(null);

	let survey = $state<VisitorSurveyCount[] | null>(null);
	let surveyLoading = $state(true);
	let surveyError = $state<string | null>(null);

	let traffic = $state<SiteTraffic | null>(null);
	let trafficLoading = $state(true);
	let trafficError = $state<string | null>(null);

	let clicksGranularity = $state(RANGE_GRANULARITY['7d']);
	let clicksMetric = $state('clicks');
	let chartMetric = $state<'visitors' | 'pageViews'>('visitors');

	const errorMessage = (error: unknown, fallback: string) =>
		error instanceof Error ? error.message : fallback;

	// Load separately so a slow Vercel call never holds up the contact clicks.
	let requestId = 0;
	$effect(() => {
		const current = range;
		const id = ++requestId;

		clicksLoading = true;
		clicksError = null;
		getContactClicks(current)
			.then((result) => {
				if (id !== requestId) return;
				clicks = result;
				clicksGranularity = RANGE_GRANULARITY[current];
			})
			.catch((error) => {
				if (id === requestId) clicksError = errorMessage(error, 'Failed to load contact clicks.');
			})
			.finally(() => {
				if (id === requestId) clicksLoading = false;
			});

		surveyLoading = true;
		surveyError = null;
		getVisitorSurveyTotals(current)
			.then((result) => {
				if (id === requestId) survey = result;
			})
			.catch((error) => {
				if (id === requestId) surveyError = errorMessage(error, 'Failed to load survey answers.');
			})
			.finally(() => {
				if (id === requestId) surveyLoading = false;
			});

		trafficLoading = true;
		trafficError = null;
		getSiteTraffic(current)
			.then((result) => {
				if (id === requestId) traffic = result;
			})
			.catch((error) => {
				if (id === requestId) trafficError = errorMessage(error, 'Failed to load site traffic.');
			})
			.finally(() => {
				if (id === requestId) trafficLoading = false;
			});
	});

	const clickMetrics = $derived<Metric[]>(
		clicks
			? [
					{
						key: 'clicks',
						label: 'Contact Clicks',
						value: formatCount(clicks.totalClicks),
						change: percentChange(clicks.totalClicks, clicks.previousTotalClicks)
					},
					{
						key: 'farms',
						label: 'Farms Contacted',
						value: formatCount(clicks.farms.length),
						change: percentChange(clicks.farms.length, clicks.previousFarmsContacted)
					}
				]
			: []
	);

	const farmRows = $derived<BreakdownRow[]>(
		clicks?.farms.map((f) => ({ key: f.farmId, label: f.farmName, value: f.clicks })) ?? []
	);

	const surveyTotal = $derived(survey?.reduce((sum, row) => sum + row.responses, 0) ?? 0);
	// Every option is listed, zeros too, so a missing group stands out. With no answers at
	// all, the panel's empty message says so instead of six zeros.
	const surveyRows = $derived<BreakdownRow[]>(
		survey && surveyTotal > 0
			? survey.map((row) => ({
					key: row.answer,
					label:
						VISITOR_SURVEY_OPTIONS.find((option) => option.value === row.answer)?.label ??
						row.answer,
					value: row.responses
				}))
			: []
	);

	const trafficMetrics = $derived<Metric[]>(
		traffic
			? [
					{
						key: 'visitors',
						label: 'Visitors',
						value: formatCount(traffic.visitors),
						change: percentChange(traffic.visitors, traffic.previousVisitors)
					},
					{
						key: 'pageViews',
						label: 'Page Views',
						value: formatCount(traffic.pageViews),
						change: percentChange(traffic.pageViews, traffic.previousPageViews)
					}
				]
			: []
	);

	function rows(list: TrafficCount[], label: (value: string) => string = (v) => v): BreakdownRow[] {
		return list.map((row) => ({ key: row.label, label: label(row.label), value: row.visitors }));
	}

	const referrerLabel = (value: string) => (value === '(none)' ? 'Direct / None' : value);
</script>

<svelte:head>
	<title>Analytics | Admin</title>
</svelte:head>

<main class="admin-page">
	<div class="admin-page__inner">
		<header class="analytics-header">
			<h1 class="admin-page__title">Analytics</h1>
			<SortDropdown
				items={ANALYTICS_RANGE_ITEMS}
				bind:selected={range}
				showSelectedLabel
				ariaLabel="Date range"
			/>
		</header>

		<section class="analytics-section" aria-labelledby="contacts-heading">
			<div class="analytics-section__heading">
				<h2 id="contacts-heading" class="analytics-section__title">Farm Contacts</h2>
			</div>

			{#if clicks === null && clicksLoading}
				<Spinner />
			{:else if clicksError && clicks === null}
				<p class="admin-empty-state">{clicksError}</p>
			{:else if clicks}
				{#if clicksError}
					<p class="analytics-error" role="alert">{clicksError}</p>
				{/if}
				<MetricCard
					metrics={clickMetrics}
					bind:selected={clicksMetric}
					selectable={(m) => m.key === 'clicks'}
					label="Contact click totals"
					stale={clicksLoading}
				>
					<TimeSeriesChart
						points={clicks.series.map((p) => ({ date: p.date, value: p.clicks }))}
						unit="contact clicks"
						granularity={clicksGranularity}
						emptyMessage="No contact clicks yet."
					/>
				</MetricCard>
				<BreakdownPanel
					tabs={[{ key: 'farms', label: 'Most Contacted Farms', rows: farmRows }]}
					columnLabel="Clicks"
					emptyMessage="No contact clicks in this range."
					stale={clicksLoading}
				/>
			{/if}
		</section>

		<section class="analytics-section" aria-labelledby="survey-heading">
			<div class="analytics-section__heading">
				<h2 id="survey-heading" class="analytics-section__title">Who's Using the Map</h2>
				<p class="analytics-section__note">
					Answers to "{VISITOR_SURVEY_QUESTION}" on the map. Answering is optional, so these show
					who answered, not how many people visited.
				</p>
			</div>

			{#if survey === null && surveyLoading}
				<Spinner />
			{:else if surveyError && survey === null}
				<p class="admin-empty-state">{surveyError}</p>
			{:else if survey}
				{#if surveyError}
					<p class="analytics-error" role="alert">{surveyError}</p>
				{/if}
				<BreakdownPanel
					tabs={[
						{
							key: 'answers',
							label: `${formatCount(surveyTotal)} ${surveyTotal === 1 ? 'Answer' : 'Answers'}`,
							rows: surveyRows
						}
					]}
					columnLabel="Responses"
					emptyMessage="No survey answers in this range."
					stale={surveyLoading}
				/>
			{/if}
		</section>

		<section class="analytics-section" aria-labelledby="traffic-heading">
			<div class="analytics-section__heading">
				<h2 id="traffic-heading" class="analytics-section__title">Site Traffic</h2>
			</div>

			{#if traffic === null && trafficLoading}
				<Spinner />
			{:else if trafficError && traffic === null}
				<p class="admin-empty-state">{trafficError}</p>
			{:else if traffic && !traffic.configured}
				<p class="admin-empty-state">
					Site traffic isn't connected yet. Set VERCEL_ANALYTICS_TOKEN, VERCEL_PROJECT_ID and
					VERCEL_TEAM_SLUG in the backend environment.
				</p>
			{:else if traffic}
				{#if trafficError}
					<p class="analytics-error" role="alert">{trafficError}</p>
				{/if}
				<MetricCard
					metrics={trafficMetrics}
					bind:selected={chartMetric}
					selectable={(m) => m.key === 'visitors' || m.key === 'pageViews'}
					label="Site traffic totals"
					stale={trafficLoading}
				>
					<TimeSeriesChart
						points={traffic.visitorsOverTime.map((p) => ({ date: p.date, value: p[chartMetric] }))}
						unit={chartMetric === 'visitors' ? 'visitors' : 'page views'}
						granularity={traffic.granularity}
						timeZone="UTC"
						emptyMessage="No traffic in this range."
					/>
					{#if traffic.granularity !== 'hour'}
						<p class="analytics-chart-note">Days are in UTC, as Vercel reports them.</p>
					{/if}
				</MetricCard>

				<div class="analytics-grid">
					<BreakdownPanel
						columnLabel="Visitors"
						stale={trafficLoading}
						tabs={[
							{ key: 'pages', label: 'Pages', rows: rows(traffic.topPages) },
							{ key: 'routes', label: 'Routes', rows: rows(traffic.topRoutes) }
						]}
					/>
					<BreakdownPanel
						columnLabel="Visitors"
						stale={trafficLoading}
						tabs={[
							{
								key: 'referrers',
								label: 'Referrers',
								rows: rows(traffic.topReferrers, referrerLabel)
							}
						]}
					/>
					<BreakdownPanel
						columnLabel="Visitors"
						stale={trafficLoading}
						tabs={[
							{
								key: 'countries',
								label: 'Countries',
								rows: rows(traffic.topCountries, countryLabel)
							}
						]}
					/>
					<BreakdownPanel
						columnLabel="Visitors"
						stale={trafficLoading}
						tabs={[
							{ key: 'devices', label: 'Devices', rows: rows(traffic.topDevices, capitalize) },
							{ key: 'browsers', label: 'Browsers', rows: rows(traffic.topBrowsers) },
							{
								key: 'os',
								label: 'Operating Systems',
								rows: rows(traffic.topOperatingSystems)
							}
						]}
					/>
				</div>
			{/if}
		</section>
	</div>
</main>

<style>
	.analytics-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.analytics-section {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.analytics-section + .analytics-section {
		margin-top: 1rem;
	}

	.analytics-section__heading {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.analytics-section__title {
		margin: 0;
		font-family: 'Figtree', sans-serif;
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-text-primary, #131927);
	}

	.analytics-section__note {
		margin: 0;
		font-size: 0.875rem;
		color: var(--color-text-secondary, #4f545e);
	}

	.analytics-error {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: 0.5rem;
		background: var(--color-danger-50, #fef1f2);
		font-size: 0.875rem;
		color: var(--color-danger-300, #9b1500);
	}

	.analytics-chart-note {
		margin: 0.5rem 0 0;
		font-size: 0.75rem;
		color: var(--color-text-secondary, #4f545e);
		text-align: right;
	}

	.analytics-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(24rem, 1fr));
		gap: 1rem;
	}
</style>
