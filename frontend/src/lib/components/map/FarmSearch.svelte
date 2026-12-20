<script lang="ts">
	import { onDestroy } from 'svelte';
	import type MapboxGeocoder from '@mapbox/mapbox-gl-geocoder';
	import type { GeocoderResult } from '@mapbox/mapbox-gl-geocoder';
	import type { Map as MapboxMap } from 'mapbox-gl';

	import { isServiceState, SERVICE_AREA_BBOX, SERVICE_AREA_CENTER } from '$lib/data/serviceArea';
	import type { PublicMapFarm } from '$lib/types/farm';
	import { searchFarmsByName } from '$lib/utils/farm-filters';

	import 'mapbox-gl/dist/mapbox-gl.css';
	import '@mapbox/mapbox-gl-geocoder/dist/mapbox-gl-geocoder.css';

	interface Props {
		map: MapboxMap | null;
		/** Farms that can be found by name. */
		farms: PublicMapFarm[];
		onSelectFarm: (farm: PublicMapFarm) => void;
	}

	let { map, farms, onSelectFarm }: Props = $props();

	// Leaves room for places below the farms when a search matches both.
	const MAX_FARM_RESULTS = 5;
	const MAX_RESULTS = 8;

	let container = $state<HTMLDivElement | null>(null);
	let geocoder: MapboxGeocoder | null = null;

	/** Matching farms in the geocoder's result format; it lists them above its own places. */
	function findFarms(search: string): GeocoderResult[] {
		return searchFarmsByName(farms, search, MAX_FARM_RESULTS).map((farm) => ({
			id: `farm.${farm.id}`,
			place_name: `${farm.farm_name}, ${farm.farm_address}`,
			center: [farm.location.lng, farm.location.lat],
			properties: { farmId: farm.id }
		}));
	}

	/** Whether a place is in Mississippi or a bordering state. A state has its code on itself. */
	function isInServiceArea(result: GeocoderResult): boolean {
		// Farms found by name are always listed.
		if (result.properties?.farmId) return true;
		const code =
			result.context?.find((item) => item.id.startsWith('region.'))?.short_code ??
			result.properties?.short_code;
		return typeof code === 'string' && isServiceState(code.replace(/^US-/i, ''));
	}

	$effect(() => {
		if (!map || !container) return;

		const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
		if (!token) return;

		const activeMap = map;
		const target = container;
		let cancelled = false;

		// Loaded lazily so Mapbox stays out of the page's initial bundle. By the time a map
		// exists, FarmMap has already downloaded mapbox-gl, so this reuses that chunk.
		Promise.all([import('mapbox-gl'), import('@mapbox/mapbox-gl-geocoder')])
			.then(([{ default: mapboxgl }, { default: Geocoder }]) => {
				if (cancelled) return;
				geocoder?.onRemove();
				const instance = new Geocoder({
					accessToken: token,
					mapboxgl,
					marker: false,
					countries: 'us',
					bbox: SERVICE_AREA_BBOX,
					proximity: SERVICE_AREA_CENTER,
					trackProximity: false,
					filter: isInServiceArea,
					placeholder: 'Search farms or locations',
					limit: MAX_RESULTS,
					localGeocoder: findFarms
				});
				instance.on('result', ({ result }) => {
					const farm = farms.find((item) => item.id === result.properties?.farmId);
					if (!farm) return;
					// Cleared so the same farm can be searched again. That focuses the input, so
					// blur it to keep a phone's keyboard from covering the farm.
					instance.clear();
					target.querySelector('input')?.blur();
					onSelectFarm(farm);
				});
				geocoder = instance;
				target.appendChild(instance.onAdd(activeMap));
			})
			.catch(() => {
				// Chunk failed to download; the map still works without location search.
			});

		return () => {
			cancelled = true;
			geocoder?.onRemove();
			geocoder = null;
		};
	});

	onDestroy(() => {
		geocoder?.onRemove();
		geocoder = null;
	});
</script>

<div class="farm-search" bind:this={container}></div>
