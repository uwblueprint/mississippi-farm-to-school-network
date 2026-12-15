<script lang="ts">
	import { ANALYTICS_RANGE_ITEMS, type AnalyticsRange } from '$lib/utils/analytics';

	interface Props {
		value: AnalyticsRange;
	}

	let { value = $bindable() }: Props = $props();
</script>

<label class="range-select">
	<span class="range-select__sr">Date range</span>
	<svg
		class="range-select__icon"
		width="16"
		height="16"
		viewBox="0 0 16 16"
		fill="none"
		aria-hidden="true"
	>
		<rect x="2" y="3" width="12" height="11" rx="2" stroke="currentColor" stroke-width="1.3" />
		<path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" stroke-width="1.3" />
	</svg>
	<select bind:value>
		{#each ANALYTICS_RANGE_ITEMS as item (item.value)}
			<option value={item.value}>{item.label}</option>
		{/each}
	</select>
	<svg
		class="range-select__chevron"
		width="12"
		height="12"
		viewBox="0 0 12 12"
		fill="none"
		aria-hidden="true"
	>
		<path d="M3 4.5 6 7.5l3-3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
	</svg>
</label>

<style>
	.range-select {
		position: relative;
		display: inline-flex;
		align-items: center;
		height: 2.5rem;
		border: 1px solid var(--color-neutral-300, #d3d5de);
		border-radius: 0.5rem;
		background: var(--color-neutral-0, #fff);
		color: var(--color-text-secondary, #4f545e);
	}

	.range-select:focus-within {
		outline: 2px solid #93a883;
		outline-offset: 2px;
	}

	.range-select__sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.range-select__icon {
		position: absolute;
		left: 0.75rem;
		pointer-events: none;
	}

	.range-select__chevron {
		position: absolute;
		right: 0.75rem;
		pointer-events: none;
	}

	select {
		appearance: none;
		height: 100%;
		min-width: 12rem;
		padding: 0 2.25rem 0 2.5rem;
		border: none;
		border-radius: 0.5rem;
		background: transparent;
		font: inherit;
		font-size: 0.875rem;
		color: var(--color-text-primary, #131927);
		cursor: pointer;
		outline: none;
	}
</style>
