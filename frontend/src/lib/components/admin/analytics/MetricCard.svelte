<script lang="ts" module>
	export type Metric = {
		key: string;
		label: string;
		/** Already formatted, e.g. "1,204". */
		value: string;
		/** Percent change vs the previous period; null hides the badge. */
		change: number | null;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		metrics: Metric[];
		/** Key of the metric shown in the chart. Omit for a card without a chart. */
		selected?: string;
		/** Metrics that can't be charted (e.g. no time series) aren't selectable. */
		selectable?: (metric: Metric) => boolean;
		label: string;
		stale?: boolean;
		children?: Snippet;
	}

	let {
		metrics,
		selected = $bindable(),
		selectable = () => true,
		label,
		stale = false,
		children
	}: Props = $props();

	const formatChange = (change: number) => `${change > 0 ? '+' : ''}${change}%`;
</script>

<section class="metric-card" class:metric-card--stale={stale} aria-label={label}>
	<div class="metric-card__tabs" role={children ? 'tablist' : undefined} aria-label={label}>
		{#each metrics as metric (metric.key)}
			{#snippet content()}
				<span class="metric-card__label">{metric.label}</span>
				<span class="metric-card__value-row">
					<span class="metric-card__value">
						{metric.value}
					</span>
					{#if metric.change !== null}
						<span class="metric-card__change" title="Compared with the previous period">
							{formatChange(metric.change)}
						</span>
					{/if}
				</span>
			{/snippet}

			{#if children && selectable(metric)}
				<button
					type="button"
					class="metric-card__tab metric-card__tab--button"
					class:metric-card__tab--active={selected === metric.key}
					role="tab"
					aria-selected={selected === metric.key}
					onclick={() => (selected = metric.key)}
				>
					{@render content()}
				</button>
			{:else}
				<!-- A total with no chart of its own: plain text, not a disabled-looking button. -->
				<div class="metric-card__tab">{@render content()}</div>
			{/if}
		{/each}
		<div class="metric-card__spacer"></div>
	</div>

	{#if children}
		<div class="metric-card__body">
			{@render children()}
		</div>
	{/if}
</section>

<style>
	.metric-card {
		border: 1px solid var(--color-neutral-300, #d3d5de);
		border-radius: 0.75rem;
		background: var(--color-neutral-0, #fff);
		overflow: hidden;
		transition: opacity 0.15s ease;
	}

	.metric-card--stale {
		opacity: 0.55;
	}

	.metric-card__tabs {
		display: flex;
		flex-wrap: wrap;
		background: var(--color-neutral-200, #f5f6f8);
	}

	.metric-card:has(.metric-card__body) .metric-card__tabs {
		border-bottom: 1px solid var(--color-neutral-300, #d3d5de);
	}

	.metric-card__tab {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.375rem;
		min-width: 13.75rem;
		padding: 1.25rem 1rem;
		border: none;
		border-right: 1px solid var(--color-neutral-300, #d3d5de);
		background: var(--color-neutral-0, #fff);
		font: inherit;
		text-align: left;
		color: inherit;
	}

	.metric-card__tab--button {
		cursor: pointer;
	}

	.metric-card__tab--button:hover {
		background: var(--color-neutral-100, #fafafa);
	}

	.metric-card__tab:focus-visible {
		outline: 2px solid #93a883;
		outline-offset: -2px;
	}

	.metric-card__tab--active::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		height: 2px;
		background: var(--color-text-primary, #131927);
	}

	.metric-card__label {
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-text-secondary, #4f545e);
	}

	.metric-card__value-row {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.metric-card__value {
		font-family: 'Figtree', sans-serif;
		font-size: 2rem;
		font-weight: 600;
		line-height: 1.1;
		color: var(--color-text-primary, #131927);
		font-variant-numeric: tabular-nums;
	}

	.metric-card__change {
		padding: 0.125rem 0.375rem;
		border-radius: 0.25rem;
		background: var(--color-neutral-200, #f5f6f8);
		font-size: 0.75rem;
		color: var(--color-text-secondary, #4f545e);
		font-variant-numeric: tabular-nums;
	}

	.metric-card__spacer {
		flex: 1;
	}

	.metric-card__body {
		padding: 1.5rem 1.5rem 1rem;
	}
</style>
