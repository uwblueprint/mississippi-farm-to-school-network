<script lang="ts">
	import type { Map as MapboxMap } from 'mapbox-gl';

	import AddFarmCard from '$lib/components/map/AddFarmCard.svelte';
	import AnnouncementLauncher from '$lib/components/map/AnnouncementLauncher.svelte';
	import FarmDetailPanel from '$lib/components/map/FarmDetailPanel.svelte';
	import FarmResultsList from '$lib/components/map/FarmResultsList.svelte';
	import FarmSearch from '$lib/components/map/FarmSearch.svelte';
	import FilterMenu from '$lib/components/map/FilterMenu.svelte';
	import SortDropdown from '$lib/components/SortDropdown.svelte';
	import { requestUserLocation, userLocation } from '$lib/state/geolocation.svelte';
	import type { PublicMapFarm } from '$lib/types/farm';
	import {
		DISTANCE_OPTIONS,
		LOCATION_TYPE_OPTIONS,
		PRODUCT_OPTIONS,
		SORT_OPTIONS,
		TAG_OPTIONS,
		emptyFarmFilters,
		getLocationNote,
		hasActiveFilters,
		type FarmFilters,
		type FarmSortKey
	} from '$lib/utils/farm-filters';

	interface Props {
		farms: PublicMapFarm[];
		totalCount: number;
		filters: FarmFilters;
		sortBy: FarmSortKey | null;
		map: MapboxMap | null;
		selectedFarmId?: string | null;
		onSelectFarm?: (farm: PublicMapFarm) => void;
		loading?: boolean;
		error?: string | null;
	}

	let {
		farms,
		totalCount,
		filters = $bindable(),
		sortBy = $bindable(),
		map,
		selectedFarmId = $bindable(null),
		onSelectFarm,
		loading = false,
		error = null
	}: Props = $props();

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
	const setDistanceSelection = (next: number[]) => {
		filters.maxDistance = next[0] ?? null;
		if (filters.maxDistance !== null) requestUserLocation();
	};

	const getSortBy = () => sortBy;
	const setSortBy = (next: string | null) => {
		sortBy = next as FarmSortKey | null;
		if (sortBy === 'distance') requestUserLocation();
	};

	function clearFilters() {
		filters = emptyFarmFilters();
	}

	const selectedFarm = $derived(farms.find((farm) => farm.id === selectedFarmId) ?? null);
	const selectedFarmIndex = $derived(
		selectedFarmId ? farms.findIndex((farm) => farm.id === selectedFarmId) : -1
	);

	function handleSelect(farm: PublicMapFarm) {
		selectedFarmId = farm.id;
		onSelectFarm?.(farm);
	}

	function handleBack() {
		selectedFarmId = null;
	}

	function handlePrevious() {
		if (selectedFarmIndex > 0) {
			handleSelect(farms[selectedFarmIndex - 1]);
		}
	}

	function handleNext() {
		if (selectedFarmIndex >= 0 && selectedFarmIndex < farms.length - 1) {
			handleSelect(farms[selectedFarmIndex + 1]);
		}
	}
</script>

<aside class="farm-map-sidebar">
	{#if selectedFarm && selectedFarmIndex >= 0}
		<FarmDetailPanel
			farm={selectedFarm}
			farmIndex={selectedFarmIndex}
			farmCount={farms.length}
			onBack={handleBack}
			onPrevious={handlePrevious}
			onNext={handleNext}
		/>
	{:else}
		<div class="farm-map-sidebar__header">
			<div class="farm-map-sidebar__search-row">
				<AnnouncementLauncher />
				<FarmSearch {map} {farms} onSelectFarm={handleSelect} />
			</div>

			<div class="farm-map-sidebar__title-row">
				<div class="farm-map-sidebar__title-group">
					<h1 class="farm-map-sidebar__title">Farms</h1>
					<span class="farm-map-sidebar__count">
						{#if !loading}
							{farms.length} {farms.length === 1 ? 'Result' : 'Results'}
						{/if}
					</span>
				</div>

				<div class="farm-map-sidebar__title-actions">
					<SortDropdown
						items={SORT_OPTIONS}
						bind:selected={getSortBy, setSortBy}
						showSelectedLabel
						ariaLabel="Sort farms by"
					/>
				</div>
			</div>

			<div class="farm-map-sidebar__filters" role="group" aria-label="Farm filters">
				<span class="farm-map-sidebar__filters-label">Filters</span>
				<FilterMenu
					label="Distance"
					options={DISTANCE_OPTIONS}
					multiple={false}
					note={locationNote}
					bind:selected={getDistanceSelection, setDistanceSelection}
				/>
				<FilterMenu
					label="Location Type"
					options={LOCATION_TYPE_OPTIONS}
					bind:selected={filters.locationTypes}
				/>
				<FilterMenu label="Products" options={PRODUCT_OPTIONS} bind:selected={filters.products} />
				<FilterMenu label="Tags" options={TAG_OPTIONS} bind:selected={filters.tags} />
				{#if hasActiveFilters(filters)}
					<button type="button" class="farm-map-sidebar__clear" onclick={clearFilters}>
						Clear all
					</button>
				{/if}
			</div>
			{#if sortBy === 'distance' && locationNote}
				<p class="farm-map-sidebar__hint">{locationNote} Sorting by name for now.</p>
			{/if}
		</div>

		<div class="farm-map-sidebar__list">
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
				onSelect={handleSelect}
				onPageChange={(next) => (page = next)}
				onClearFilters={clearFilters}
			/>
		</div>
	{/if}
</aside>
