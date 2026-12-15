<script module lang="ts">
	/** Cards per list page; the map still shows every farm. */
	export const FARM_PAGE_SIZE = 20;

	/** How many thumbs on the page get fetchpriority=high (likely above the fold). */
	const HIGH_PRIORITY_THUMBS = 5;

	/** First, last, and the pages around `current`, with `null` marking each gap. */
	function pageLinks(current: number, count: number): (number | null)[] {
		const links: (number | null)[] = [];
		for (let page = 1; page <= count; page++) {
			if (page === 1 || page === count || Math.abs(page - current) <= 1) {
				links.push(page);
			} else if (links.at(-1) !== null) {
				links.push(null);
			}
		}
		return links;
	}
</script>

<script lang="ts">
	import Spinner from '$lib/components/Spinner.svelte';
	import FarmListItem from '$lib/components/map/FarmListItem.svelte';
	import type { PublicMapFarm } from '$lib/types/farm';

	interface Props {
		farms: PublicMapFarm[];
		totalCount: number;
		/** 1-based list page; owned by the parent so it survives opening a farm. */
		page: number;
		selectedFarmId: string | null;
		loading: boolean;
		error: string | null;
		onSelect: (farm: PublicMapFarm) => void;
		onPageChange: (page: number) => void;
		onClearFilters: () => void;
	}

	let {
		farms,
		totalCount,
		page,
		selectedFarmId,
		loading,
		error,
		onSelect,
		onPageChange,
		onClearFilters
	}: Props = $props();

	let listTop = $state<HTMLElement | null>(null);

	const pageCount = $derived(Math.ceil(farms.length / FARM_PAGE_SIZE));
	const pageFarms = $derived(farms.slice((page - 1) * FARM_PAGE_SIZE, page * FARM_PAGE_SIZE));

	function goTo(next: number) {
		onPageChange(next);
		listTop?.scrollIntoView({ block: 'nearest' });
	}
</script>

{#if loading}
	<Spinner />
{:else if error}
	<p class="farm-map-sidebar__status farm-map-sidebar__status--error">{error}</p>
{:else if totalCount === 0}
	<p class="farm-map-sidebar__status">No approved farms to show yet.</p>
{:else if farms.length === 0}
	<div class="farm-map-sidebar__status">
		<p>No farms match these filters.</p>
		<button type="button" class="farm-map-sidebar__clear" onclick={onClearFilters}>
			Clear filters
		</button>
	</div>
{:else}
	<div bind:this={listTop}></div>
	{#each pageFarms as farm, index (farm.id)}
		<FarmListItem
			{farm}
			selected={selectedFarmId === farm.id}
			eager
			lcp={index < HIGH_PRIORITY_THUMBS}
			{onSelect}
		/>
	{/each}
	{#if pageCount > 1}
		<nav class="farm-map-sidebar__pages" aria-label="Farm list pages">
			<button
				type="button"
				class="farm-map-sidebar__page"
				aria-label="Previous page"
				disabled={page === 1}
				onclick={() => goTo(page - 1)}
			>
				‹
			</button>
			{#each pageLinks(page, pageCount) as link, index (link ?? `gap-${index}`)}
				{#if link === null}
					<span class="farm-map-sidebar__page-gap" aria-hidden="true">…</span>
				{:else}
					<button
						type="button"
						class="farm-map-sidebar__page"
						class:farm-map-sidebar__page--current={link === page}
						aria-current={link === page ? 'page' : undefined}
						onclick={() => goTo(link)}
					>
						{link}
					</button>
				{/if}
			{/each}
			<button
				type="button"
				class="farm-map-sidebar__page"
				aria-label="Next page"
				disabled={page === pageCount}
				onclick={() => goTo(page + 1)}
			>
				›
			</button>
		</nav>
	{/if}
{/if}
