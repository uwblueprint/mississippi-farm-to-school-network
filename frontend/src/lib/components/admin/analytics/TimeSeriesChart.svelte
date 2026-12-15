<script lang="ts" module>
	export type SeriesPoint = { date: string; value: number };
</script>

<script lang="ts">
	import {
		formatBucket,
		formatCompact,
		formatCount,
		type TrafficGranularity
	} from '$lib/utils/analytics';

	interface Props {
		points: SeriesPoint[];
		/** Plural, lower-case unit for the tooltip and label, e.g. "visitors". */
		unit: string;
		granularity: TrafficGranularity;
		/** Zone the buckets were cut in, for date labels. Omit for the viewer's own. */
		timeZone?: string;
		emptyMessage?: string;
	}

	let {
		points,
		unit,
		granularity,
		timeZone,
		emptyMessage = 'No data in this range.'
	}: Props = $props();

	// Validated with the dataviz palette checker (chroma, lightness, contrast on white);
	// the brand's #587244 reads too gray for a data line.
	const LINE_COLOR = '#4f8a2b';
	const HEIGHT = 300;
	const PAD = { top: 12, right: 12, bottom: 32, left: 44 };
	const MAX_X_LABELS = 8;

	let width = $state(0);
	let activeIndex = $state<number | null>(null);

	const plotWidth = $derived(Math.max(0, width - PAD.left - PAD.right));
	const plotHeight = HEIGHT - PAD.top - PAD.bottom;
	const values = $derived(points.map((p) => p.value));

	// Four gridline steps, each a whole number: the values are counts, so an axis of
	// 0.8 / 1.5 / 2.3 would be meaningless. Small maxes round up (3 -> 0,1,2,3,4).
	function niceMax(value: number): number {
		if (value <= 0) return 4;
		const raw = value / 4;
		const magnitude = 10 ** Math.floor(Math.log10(raw));
		const factors = magnitude >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10];
		const step = Math.max(1, (factors.find((f) => f * magnitude >= raw) ?? 10) * magnitude);
		return step * 4;
	}

	const yMax = $derived(niceMax(Math.max(0, ...values)));
	const yTicks = $derived([0, 0.25, 0.5, 0.75, 1].map((t) => t * yMax));

	const x = (i: number) =>
		PAD.left + (points.length <= 1 ? plotWidth / 2 : (i / (points.length - 1)) * plotWidth);
	const y = (v: number) => PAD.top + plotHeight - (v / yMax) * plotHeight;
	const pt = (i: number) => `${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`;

	// The last bucket is the current, unfinished period (the range always ends "now"),
	// so like Vercel it's drawn dashed rather than as a misleading drop.
	const solidCount = $derived(points.length > 2 ? points.length - 1 : points.length);
	const solidPath = $derived(
		values
			.slice(0, solidCount)
			.map((_, i) => `${i === 0 ? 'M' : 'L'}${pt(i)}`)
			.join(' ')
	);
	const dashedPath = $derived(
		solidCount < points.length ? `M${pt(solidCount - 1)} L${pt(points.length - 1)}` : ''
	);
	const areaPath = $derived(
		points.length === 0
			? ''
			: `M${x(0)},${y(0)} ` +
					values.map((_, i) => `L${pt(i)}`).join(' ') +
					` L${x(points.length - 1)},${y(0)} Z`
	);

	const xTickIndexes = $derived.by(() => {
		if (points.length <= MAX_X_LABELS) return points.map((_, i) => i);
		const step = (points.length - 1) / (MAX_X_LABELS - 1);
		return Array.from({ length: MAX_X_LABELS }, (_, i) => Math.round(i * step));
	});

	function onPointerMove(event: PointerEvent) {
		if (points.length === 0) return;
		const rect = (event.currentTarget as SVGElement).getBoundingClientRect();
		const ratio = plotWidth === 0 ? 0 : (event.clientX - rect.left - PAD.left) / plotWidth;
		activeIndex = Math.min(points.length - 1, Math.max(0, Math.round(ratio * (points.length - 1))));
	}

	function onKeyDown(event: KeyboardEvent) {
		if (points.length === 0 || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
		event.preventDefault();
		const delta = event.key === 'ArrowRight' ? 1 : -1;
		activeIndex = Math.min(points.length - 1, Math.max(0, (activeIndex ?? -delta) + delta));
	}

	const active = $derived(activeIndex === null ? null : points[activeIndex]);
	const isPartial = $derived(activeIndex !== null && activeIndex === points.length - 1);
	const tooltipLeft = $derived(activeIndex === null ? 0 : x(activeIndex));
</script>

<div class="series-chart" bind:clientWidth={width}>
	{#if points.length === 0}
		<p class="series-chart__empty">{emptyMessage}</p>
	{:else if width > 0}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			{width}
			height={HEIGHT}
			role="img"
			aria-label="{unit} over time. Use the left and right arrow keys to read each point."
			tabindex="0"
			onpointermove={onPointerMove}
			onpointerleave={() => (activeIndex = null)}
			onkeydown={onKeyDown}
			onblur={() => (activeIndex = null)}
		>
			<defs>
				<linearGradient id="series-chart-fill" x1="0" x2="0" y1="0" y2="1">
					<stop offset="0%" stop-color={LINE_COLOR} stop-opacity="0.16" />
					<stop offset="100%" stop-color={LINE_COLOR} stop-opacity="0.02" />
				</linearGradient>
			</defs>

			{#each yTicks as tick (tick)}
				<line
					class="series-chart__grid"
					x1={PAD.left}
					x2={PAD.left + plotWidth}
					y1={y(tick)}
					y2={y(tick)}
				/>
				<text
					class="series-chart__axis"
					x={PAD.left - 10}
					y={y(tick)}
					dy="0.32em"
					text-anchor="end"
				>
					{formatCompact(tick)}
				</text>
			{/each}

			{#each xTickIndexes as i (i)}
				<text
					class="series-chart__axis"
					x={x(i)}
					y={HEIGHT - 10}
					text-anchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
				>
					{formatBucket(points[i].date, granularity, timeZone)}
				</text>
			{/each}

			<path d={areaPath} fill="url(#series-chart-fill)" />
			<path
				d={solidPath}
				fill="none"
				stroke={LINE_COLOR}
				stroke-width="2"
				stroke-linejoin="round"
			/>
			{#if dashedPath}
				<path
					d={dashedPath}
					fill="none"
					stroke={LINE_COLOR}
					stroke-width="2"
					stroke-dasharray="4 4"
				/>
			{/if}

			{#if active && activeIndex !== null}
				<line
					class="series-chart__crosshair"
					x1={x(activeIndex)}
					x2={x(activeIndex)}
					y1={PAD.top}
					y2={PAD.top + plotHeight}
				/>
				<circle
					cx={x(activeIndex)}
					cy={y(values[activeIndex])}
					r="4.5"
					fill={LINE_COLOR}
					stroke="#fff"
					stroke-width="2"
				/>
			{/if}
		</svg>

		{#if active}
			<div
				class="series-chart__tooltip"
				class:series-chart__tooltip--flip={tooltipLeft > width - 180}
				style:left="{tooltipLeft}px"
				role="status"
			>
				<span class="series-chart__tooltip-date">
					{formatBucket(active.date, granularity, timeZone)}{isPartial ? ' (so far)' : ''}
				</span>
				<span class="series-chart__tooltip-row">
					<span class="series-chart__key" style:background={LINE_COLOR}></span>
					<strong>{formatCount(active.value)}</strong>
					{unit}
				</span>
			</div>
		{/if}
	{/if}
</div>

<style>
	.series-chart {
		position: relative;
		width: 100%;
		min-height: 300px;
	}

	.series-chart svg {
		display: block;
		overflow: visible;
		outline: none;
	}

	.series-chart svg:focus-visible {
		outline: 2px solid #93a883;
		outline-offset: 4px;
		border-radius: 4px;
	}

	.series-chart__empty {
		margin: 0;
		padding: 7rem 0;
		text-align: center;
		color: var(--color-text-secondary, #4f545e);
	}

	.series-chart__grid {
		stroke: #eceef2;
		stroke-width: 1;
	}

	.series-chart__axis {
		font-size: 0.75rem;
		fill: var(--color-text-secondary, #4f545e);
		font-variant-numeric: tabular-nums;
	}

	.series-chart__crosshair {
		stroke: var(--color-neutral-400, #9ea0ad);
		stroke-width: 1;
	}

	.series-chart__tooltip {
		position: absolute;
		top: 0;
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		margin-left: 0.75rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--color-neutral-300, #d3d5de);
		border-radius: 0.5rem;
		background: #fff;
		box-shadow: 0 4px 12px rgb(19 25 39 / 0.08);
		font-size: 0.8125rem;
		color: var(--color-text-primary, #131927);
		white-space: nowrap;
		pointer-events: none;
	}

	.series-chart__tooltip--flip {
		transform: translateX(calc(-100% - 1.5rem));
	}

	.series-chart__tooltip-date {
		color: var(--color-text-secondary, #4f545e);
	}

	.series-chart__tooltip-row {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}

	.series-chart__key {
		display: inline-block;
		width: 0.75rem;
		height: 2px;
		border-radius: 1px;
	}
</style>
