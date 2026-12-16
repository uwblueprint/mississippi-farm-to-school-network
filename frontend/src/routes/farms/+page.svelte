<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { MediaQuery } from 'svelte/reactivity';
	import type { Map as MapboxMap } from 'mapbox-gl';

	import FarmListSidebar from '$lib/components/map/FarmListSidebar.svelte';
	import FarmMap from '$lib/components/map/FarmMap.svelte';
	import FarmMapTopBar from '$lib/components/map/FarmMapTopBar.svelte';
	import FarmsMobileLayout from '$lib/components/map/FarmsMobileLayout.svelte';
	import AnnouncementBar from '$lib/components/map/AnnouncementBar.svelte';
	import FarmerWelcomeModal from '$lib/components/map/FarmerWelcomeModal.svelte';
	import { subscribeAuthTokenCookie } from '$lib/auth';
	import { setAnnouncements } from '$lib/state/announcementBar.svelte';
	import { requestUserLocation, userLocation } from '$lib/state/geolocation.svelte';
	import { farmDtoToMapFarm, type FarmDto } from '$lib/utils/farm-adapter';
	import { getMarkerType } from '$lib/utils/farm-tags';
	import {
		EMPTY_FARM_FILTERS,
		filterFarms,
		sortFarms,
		type FarmFilters,
		type FarmSortKey
	} from '$lib/utils/farm-filters';
	import type { PublicMapFarm } from '$lib/types/farm';
	import '$lib/styles/map/farm-map.css';

	let { data } = $props();

	// Below this the list and map don't fit side by side even with the list at its
	// narrowest (see .farm-map-sidebar in farm-map.css).
	// svelte-ignore state_referenced_locally
	const isMobile = new MediaQuery('(width < 48rem)', data.isMobileGuess);

	let map = $state<MapboxMap | null>(null);
	let selectedFarmId = $state<string | null>(null);
	// svelte-ignore state_referenced_locally
	let farms = $state<PublicMapFarm[]>(data.farms?.map(farmDtoToMapFarm) ?? []);
	// svelte-ignore state_referenced_locally
	let loading = $state(data.farms === null);
	let loadError = $state<string | null>(null);
	let filters = $state<FarmFilters>({ ...EMPTY_FARM_FILTERS });
	let sortBy = $state<FarmSortKey | null>(null);
	const WELCOME_KEY = 'farm-map-welcome-dismissed';
	// Storage can be blocked (site data disabled, some webviews) and then throws;
	// the map must still render, so skip the modal rather than fail.
	function welcomeDismissed(): boolean {
		try {
			return localStorage.getItem(WELCOME_KEY) !== null;
		} catch {
			return true;
		}
	}
	// Decided in the browser (see syncUser): the server can't read the dismissal.
	let showWelcome = $state(false);

	function closeWelcome() {
		try {
			localStorage.setItem(WELCOME_KEY, '1');
		} catch {
			// can't remember the dismissal; it just shows again next visit
		}
		showWelcome = false;
	}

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

			farms = ((body.farms ?? []) as FarmDto[]).map(farmDtoToMapFarm);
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

	/**
	 * Signing in or out happens in the browser, so the server-loaded `user` behind the top
	 * bar can be out of date. Only done on this page: refreshing cancels a navigation in
	 * progress, which would break the redirects on the auth and dashboard pages.
	 */
	function syncUser(signedIn: boolean) {
		// The visitor may have left, or be leaving, by the time the token is ready. While
		// they arrive from another page, `navigating.to` is still this page.
		const route = navigating.to ? navigating.to.route.id : page.route.id;
		if (route !== '/farms') return;
		if (signedIn !== Boolean(page.data.user)) void invalidate('app:user');
		// Signed-in admins and farmers already know what they're here for.
		showWelcome = !signedIn && !welcomeDismissed();
	}

	onMount(() => {
		requestUserLocation();
		if (data.farms === null) void loadFarms();
		void loadAnnouncements();
		return subscribeAuthTokenCookie((user) => syncUser(user !== null));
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
	/>
{:else}
	<div class="farm-map-shell">
		<FarmMapTopBar />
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

{#if showWelcome}
	<FarmerWelcomeModal onDismiss={closeWelcome} />
{/if}
