<script lang="ts">
	import Spinner from '$lib/components/Spinner.svelte';
	import BreakdownPanel, {
		type BreakdownRow
	} from '$lib/components/admin/analytics/BreakdownPanel.svelte';
	import MetricCard, { type Metric } from '$lib/components/admin/analytics/MetricCard.svelte';
	import RangeSelect from '$lib/components/admin/analytics/RangeSelect.svelte';
	import TimeSeriesChart from '$lib/components/admin/analytics/TimeSeriesChart.svelte';
	import {
		RANGE_GRANULARITY,
		capitalize,
		countryLabel,
		formatCount,
		getContactClicks,
		getSiteTraffic,
		percentChange,
		type AnalyticsRange,
		type ContactClicksSummary,
		type SiteTraffic,
		type TrafficCount
	} from '$lib/utils/analytics';

	let range = $state<AnalyticsRange>('7d');

	let clicks = $state<ContactClicksSummary | null>(null);
	let clicksLoading = $state(true);
	let clicksError = $state<string | null>(null);

	let traffic = $state<SiteTraffic | null>(null);
	let trafficLoading = $state(true);
	let trafficError = $state<string | null>(null);

	let clicksGranularity = $state(RANGE_GRANULARITY['7d']);
	let clicksMetric = $state('clicks');
	let chartMetric = $state<'visitors' | 'pageViews'>('visitors');

	// The backend starts later than asked when Vercel's plan doesn't keep that much history.
	const trafficCut = $derived.by(() => {
		if (!traffic?.configured) return null;
		const cutBy = Date.parse(traffic.dataSince) - Date.parse(traffic.requestedFrom);
		if (cutBy < 24 * 60 * 60 * 1000) return null;
		return new Date(traffic.dataSince).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric'
		});
	});

	const errorMessage = (error: unknown, fallback: string) =>
		error instanceof Error ? error.message : fallback;

	// The two sections load independently, so a slow or failing Vercel call never holds up
	// the contact clicks. Previous results stay on screen (dimmed) while a new range loads.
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
			<RangeSelect bind:value={range} />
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

		<section class="analytics-section" aria-labelledby="traffic-heading">
			<div class="analytics-section__heading">
				<h2 id="traffic-heading" class="analytics-section__title">Site Traffic</h2>
				{#if trafficCut}
					<p class="analytics-section__hint">
						Vercel's current plan keeps about a month of data, so this shows {trafficCut} onward.
					</p>
				{/if}
			</div>

			{#if traffic === null && trafficLoading}
				<Spinner />
			{:else if trafficError && traffic === null}
				<p class="admin-empty-state">{trafficError}</p>
			{:else if traffic && !traffic.configured}
				<p class="admin-empty-state">
					Site traffic isn't connected yet. Set VERCEL_ANALYTICS_TOKEN and VERCEL_PROJECT_ID (and
					VERCEL_TEAM_SLUG or VERCEL_TEAM_ID for a team project) in the backend environment.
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

	.analytics-section__hint {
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
