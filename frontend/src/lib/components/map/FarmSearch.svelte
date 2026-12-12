<script lang="ts">
	import { onDestroy } from 'svelte';
	import type MapboxGeocoder from '@mapbox/mapbox-gl-geocoder';
	import type { Map as MapboxMap } from 'mapbox-gl';

	import 'mapbox-gl/dist/mapbox-gl.css';
	import '@mapbox/mapbox-gl-geocoder/dist/mapbox-gl-geocoder.css';

	interface Props {
		map: MapboxMap | null;
	}

	let { map }: Props = $props();

	let container = $state<HTMLDivElement | null>(null);
	let geocoder: MapboxGeocoder | null = null;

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
				geocoder = new Geocoder({
					accessToken: token,
					mapboxgl,
					marker: false,
					countries: 'us',
					bbox: [-91.7, 30.1, -88.4, 35.0],
					placeholder: 'Search Location'
				});
				target.appendChild(geocoder.onAdd(activeMap));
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
