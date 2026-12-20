<script lang="ts" module>
	export type BreakdownRow = { key: string; label: string; value: number };
	export type BreakdownTab = { key: string; label: string; rows: BreakdownRow[] };
</script>

<script lang="ts">
	import { formatCompact, formatCount } from '$lib/utils/analytics';

	interface Props {
		tabs: BreakdownTab[];
		columnLabel: string;
		emptyMessage?: string;
		stale?: boolean;
	}

	let {
		tabs,
		columnLabel,
		emptyMessage = 'No data for this range.',
		stale = false
	}: Props = $props();

	let activeKey = $state<string | null>(null);
	const active = $derived(tabs.find((t) => t.key === activeKey) ?? tabs[0]);
	const max = $derived(Math.max(1, ...(active?.rows.map((r) => r.value) ?? [])));
</script>

<section class="breakdown" class:breakdown--stale={stale}>
	<header class="breakdown__header">
		<div class="breakdown__tabs" role="tablist">
			{#each tabs as tab (tab.key)}
				<button
					type="button"
					role="tab"
					class="breakdown__tab"
					class:breakdown__tab--active={tab.key === active?.key}
					aria-selected={tab.key === active?.key}
					onclick={() => (activeKey = tab.key)}
				>
					{tab.label}
				</button>
			{/each}
		</div>
		<span class="breakdown__column">{columnLabel}</span>
	</header>

	{#if !active || active.rows.length === 0}
		<p class="breakdown__empty">{emptyMessage}</p>
	{:else}
		<ol class="breakdown__rows">
			{#each active.rows as row (row.key)}
				<li class="breakdown__row" title="{row.label}: {formatCount(row.value)}">
					<!-- A sliver keeps small values visible; zero gets no bar at all. -->
					{#if row.value > 0}
						<span
							class="breakdown__bar"
							style:width="{Math.max(2, (row.value / max) * 100)}%"
							aria-hidden="true"
						></span>
					{/if}
					<span class="breakdown__label">{row.label}</span>
					<span class="breakdown__value">{formatCompact(row.value)}</span>
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	.breakdown {
		display: flex;
		flex-direction: column;
		min-width: 0;
		border: 1px solid var(--color-neutral-300, #d3d5de);
		border-radius: 0.75rem;
		background: var(--color-neutral-0, #fff);
		transition: opacity 0.15s ease;
	}

	.breakdown--stale {
		opacity: 0.55;
	}

	.breakdown__header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0 1.25rem;
		border-bottom: 1px solid var(--color-neutral-300, #d3d5de);
	}

	.breakdown__tabs {
		display: flex;
		gap: 1.5rem;
		overflow-x: auto;
	}

	.breakdown__tab {
		position: relative;
		padding: 1rem 0;
		border: none;
		background: none;
		font: inherit;
		font-size: 0.875rem;
		color: var(--color-text-secondary, #4f545e);
		white-space: nowrap;
		cursor: pointer;
	}

	.breakdown__tab:hover {
		color: var(--color-text-primary, #131927);
	}

	.breakdown__tab:focus-visible {
		outline: 2px solid #93a883;
		outline-offset: 2px;
		border-radius: 2px;
	}

	.breakdown__tab--active {
		font-weight: 500;
		color: var(--color-text-primary, #131927);
	}

	.breakdown__tab--active::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		height: 2px;
		background: var(--color-text-primary, #131927);
	}

	.breakdown__column {
		font-size: 0.6875rem;
		font-weight: 500;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--color-text-secondary, #4f545e);
		white-space: nowrap;
	}

	.breakdown__empty {
		margin: 0;
		padding: 3rem 1.25rem;
		text-align: center;
		font-size: 0.875rem;
		color: var(--color-text-secondary, #4f545e);
	}

	.breakdown__rows {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		padding: 0.75rem;
		list-style: none;
	}

	.breakdown__row {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		height: 2.25rem;
		padding: 0 0.75rem;
		font-size: 0.875rem;
	}

	.breakdown__bar {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 0.375rem;
		background: #eef2ea;
	}

	.breakdown__row:hover .breakdown__bar {
		background: #e2e8d9;
	}

	.breakdown__label {
		position: relative;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--color-text-primary, #131927);
	}

	.breakdown__value {
		position: relative;
		font-weight: 600;
		color: var(--color-text-primary, #131927);
		font-variant-numeric: tabular-nums;
	}
</style>
