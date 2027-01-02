<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Map as MapboxMap } from 'mapbox-gl';

	import AddFarmCard from '$lib/components/map/AddFarmCard.svelte';
	import FarmDetailPanel from '$lib/components/map/FarmDetailPanel.svelte';
	import FarmMap from '$lib/components/map/FarmMap.svelte';
	import FarmMapTopBar from '$lib/components/map/FarmMapTopBar.svelte';
	import FarmResultsList from '$lib/components/map/FarmResultsList.svelte';
	import FarmSearch from '$lib/components/map/FarmSearch.svelte';
	import FilterMenu from '$lib/components/map/FilterMenu.svelte';
	import MobileBottomSheet, { type SheetSnap } from '$lib/components/map/MobileBottomSheet.svelte';
	import { userLocation } from '$lib/state/geolocation.svelte';
	import {
		DISTANCE_OPTIONS,
		EMPTY_FARM_FILTERS,
		LOCATION_TYPE_OPTIONS,
		PRODUCT_OPTIONS,
		SORT_OPTIONS,
		TAG_OPTIONS,
		getLocationNote,
		hasActiveFilters,
		type FarmFilters,
		type FarmSortKey
	} from '$lib/utils/farm-filters';
	import type { PublicMapFarm } from '$lib/types/farm';

	interface Props {
		farms: PublicMapFarm[];
		totalCount: number;
		filters: FarmFilters;
		sortBy: FarmSortKey | null;
		selectedFarmId?: string | null;
		loading?: boolean;
		error?: string | null;
		/** Shown over the top of the results list, and only while the list is open. */
		survey?: Snippet;
	}

	let {
		farms,
		totalCount,
		filters = $bindable(),
		sortBy = $bindable(),
		selectedFarmId = $bindable(null),
		loading = false,
		error = null,
		survey
	}: Props = $props();

	let map = $state<MapboxMap | null>(null);
	let snap = $state<SheetSnap>('half');
	let sheetHeight = $state(0);
	let topBarHeight = $state(0);

	const locationNote = $derived(getLocationNote(userLocation.status));

	// Back to the first page whenever filtering or sorting changes which farms are listed
	// or their order. Compares ids because `farms` is also a new array, with the same
	// farms, when the visitor's location arrives.
	const listedIds = $derived(farms.map((farm) => farm.id).join());
	let page = $derived.by(() => {
		void listedIds;
		return 1;
	});

	const getDistanceSelection = () => (filters.maxDistance === null ? [] : [filters.maxDistance]);
	const setDistanceSelection = (next: number[]) => (filters.maxDistance = next[0] ?? null);

	const getSortSelection = () => (sortBy === null ? [] : [sortBy]);
	const setSortSelection = (next: FarmSortKey[]) => (sortBy = next[0] ?? null);

	const sortLabel = $derived(SORT_OPTIONS.find((option) => option.value === sortBy)?.label);

	const selectedFarm = $derived(farms.find((farm) => farm.id === selectedFarmId) ?? null);
	const selectedFarmIndex = $derived(
		selectedFarmId ? farms.findIndex((farm) => farm.id === selectedFarmId) : -1
	);

	function clearFilters() {
		filters = { ...EMPTY_FARM_FILTERS };
	}

	/** Pin or list tap: half shows the farm card and still leaves its pin in view. */
	function showFarm(farm: PublicMapFarm | null) {
		if (!farm) return;
		selectedFarmId = farm.id;
		snap = 'half';
	}

	function handlePrevious() {
		if (selectedFarmIndex > 0) selectedFarmId = farms[selectedFarmIndex - 1].id;
	}

	function handleNext() {
		if (selectedFarmIndex >= 0 && selectedFarmIndex < farms.length - 1) {
			selectedFarmId = farms[selectedFarmIndex + 1].id;
		}
	}
</script>

<div
	class="farm-map-mobile"
	class:farm-map-mobile--sheet-full={snap === 'full'}
	style:--sheet-height="{sheetHeight}px"
	style:--top-bar-height="{topBarHeight}px"
>
	<div class="farm-map-mobile__map">
		<FarmMap
			{farms}
			bind:selectedFarmId
			selectionStyle="highlight"
			topInset={topBarHeight}
			bottomInset={sheetHeight}
			onSelectFarm={showFarm}
			onMapReady={(instance) => (map = instance)}
		/>
	</div>

	<header class="farm-map-mobile__top" bind:offsetHeight={topBarHeight}>
		<FarmMapTopBar />
		<div class="farm-map-mobile__search-card">
			<div class="farm-map-mobile__search">
				<FarmSearch {map} {farms} onSelectFarm={showFarm} />
			</div>
		</div>

		<div class="farm-map-mobile__chips" role="group" aria-label="Farm filters and sort">
			<FilterMenu
				variant="sheet"
				label="Distance"
				options={DISTANCE_OPTIONS}
				multiple={false}
				note={locationNote}
				bind:selected={getDistanceSelection, setDistanceSelection}
			/>
			<FilterMenu
				variant="sheet"
				label="Location Type"
				options={LOCATION_TYPE_OPTIONS}
				bind:selected={filters.locationTypes}
			/>
			<FilterMenu
				variant="sheet"
				label="Products"
				options={PRODUCT_OPTIONS}
				bind:selected={filters.products}
			/>
			<FilterMenu variant="sheet" label="Tags" options={TAG_OPTIONS} bind:selected={filters.tags} />
			<FilterMenu
				variant="sheet"
				label={sortLabel ? `Sort: ${sortLabel}` : 'Sort'}
				title="Sort by"
				showBadge={false}
				options={SORT_OPTIONS}
				multiple={false}
				note={sortBy === 'distance' ? locationNote : undefined}
				bind:selected={getSortSelection, setSortSelection}
			/>
			{#if hasActiveFilters(filters)}
				<button type="button" class="farm-map-mobile__clear-chip" onclick={clearFilters}>
					Clear all
				</button>
			{/if}
		</div>
	</header>

	<MobileBottomSheet
		bind:snap
		bind:visibleHeight={sheetHeight}
		topReserve={topBarHeight}
		label="Farm results"
	>
		{#snippet header()}
			<div class="farm-map-mobile__sheet-header">
				<p class="farm-map-mobile__count">
					{#if !loading}
						{farms.length} {farms.length === 1 ? 'Result' : 'Results'}
					{/if}
				</p>
			</div>
		{/snippet}

		{#if selectedFarm && selectedFarmIndex >= 0}
			<FarmDetailPanel
				farm={selectedFarm}
				farmIndex={selectedFarmIndex}
				farmCount={farms.length}
				onBack={() => (selectedFarmId = null)}
				onPrevious={handlePrevious}
				onNext={handleNext}
			/>
		{:else}
			<!-- At peek only the header shows, so the survey waits for the list to open. -->
			{#if survey && snap !== 'peek'}
				{@render survey()}
			{/if}
			<div class="farm-map-mobile__list">
				{#if sortBy === 'distance' && locationNote}
					<p class="farm-map-mobile__hint">{locationNote} Sorting by name for now.</p>
				{/if}
				{#if !loading}
					<AddFarmCard />
				{/if}
				<FarmResultsList
					{farms}
					{totalCount}
					{page}
					{selectedFarmId}
					{loading}
					{error}
					onSelect={showFarm}
					onPageChange={(next) => (page = next)}
					onClearFilters={clearFilters}
				/>
			</div>
		{/if}
	</MobileBottomSheet>
</div>
