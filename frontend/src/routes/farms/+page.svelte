<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import type { Map as MapboxMap } from 'mapbox-gl';
	import { onAuthStateChanged } from 'firebase/auth';

	import FarmListSidebar from '$lib/components/map/FarmListSidebar.svelte';
	import FarmMap from '$lib/components/map/FarmMap.svelte';
	import FarmsMobileLayout from '$lib/components/map/FarmsMobileLayout.svelte';
	import AnnouncementBar from '$lib/components/map/AnnouncementBar.svelte';
	import { getFirebaseAuth } from '$lib/firebase';
	import { setAnnouncements } from '$lib/state/announcementBar.svelte';
	import { requestUserLocation, userLocation } from '$lib/state/geolocation.svelte';
	import { farmDtoToMapFarm, type FarmDto } from '$lib/utils/farm-adapter';
	import { getMarkerType } from '$lib/utils/farm-tags';
	import {
		emptyFarmFilters,
		filterFarms,
		sortFarms,
		type FarmFilters,
		type FarmSortKey
	} from '$lib/utils/farm-filters';
	import { resolveFarmDisplayImages } from '$lib/utils/farm-images';
	import type { MapFarm } from '$lib/types/farm';
	import '$lib/styles/map/farm-map.css';

	const isMobile = new MediaQuery('(width < 48rem)');

	let map = $state<MapboxMap | null>(null);
	let selectedFarmId = $state<string | null>(null);
	let farms = $state<MapFarm[]>([]);
	let isLoggedIn = $state(false);
	let filters = $state<FarmFilters>(emptyFarmFilters());
	let sortBy = $state<FarmSortKey | null>(null);
	let loading = $state(true);
	let loadError = $state<string | null>(null);

	// Filter first, then sort; both the list and the map show this subset.
	const visibleFarms = $derived(
		sortFarms(filterFarms(farms, filters, userLocation.coords), sortBy, userLocation.coords).map(
			(farm) => ({
				...farm,
				markerType: getMarkerType(farm, filters.locationTypes)
			})
		)
	);

	async function loadAnnouncements() {
		try {
			const res = await fetch('/api/announcements/live');
			const body = await res.json();
			if (res.ok && body.ok) setAnnouncements(body.announcements);
		} catch {
			// the banner is non-essential; the map still works without it
		}
	}

	async function loadFarms() {
		loading = true;
		loadError = null;

		try {
			const res = await fetch('/api/farms');
			const body = await res.json();

			if (!res.ok || !body.ok) {
				loadError = body.errors?.[0]?.message ?? 'Failed to load farms.';
				farms = [];
				return;
			}

			const mapped = ((body.farms ?? []) as FarmDto[]).map(farmDtoToMapFarm);
			farms = await Promise.all(
				mapped.map(async (farm) => {
					const images = await resolveFarmDisplayImages(farm);
					return { ...farm, ...images };
				})
			);
		} catch {
			loadError = 'Network error. Check your connection and try again.';
			farms = [];
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (selectedFarmId && !visibleFarms.some((farm) => farm.id === selectedFarmId)) {
			selectedFarmId = null;
		}
	});

	onMount(() => {
		requestUserLocation();
		void loadFarms();
		void loadAnnouncements();

		const unsubscribe = onAuthStateChanged(getFirebaseAuth(), (user) => {
			isLoggedIn = !!user?.emailVerified;
		});
		return unsubscribe;
	});
</script>

<svelte:head>
	<title>Farms | Mississippi Farm to School Network</title>
</svelte:head>

{#if isMobile.current}
	<FarmsMobileLayout
		farms={visibleFarms}
		totalCount={farms.length}
		bind:filters
		bind:sortBy
		bind:selectedFarmId
		{loading}
		error={loadError}
		createFarmHref={isLoggedIn ? '/farmer/farms' : '/login'}
	/>
{:else}
	<div class="farm-map-shell">
		<AnnouncementBar onLayoutChange={() => map?.resize()} />
		<div class="farm-map-page">
			<FarmListSidebar
				farms={visibleFarms}
				totalCount={farms.length}
				bind:filters
				bind:sortBy
				bind:selectedFarmId
				{map}
				{loading}
				error={loadError}
				createFarmHref={isLoggedIn ? '/farmer/farms' : '/login'}
			/>
			<div class="farm-map-panel">
				<FarmMap
					farms={visibleFarms}
					bind:selectedFarmId
					onMapReady={(instance) => (map = instance)}
				/>
			</div>
		</div>
	</div>
{/if}
