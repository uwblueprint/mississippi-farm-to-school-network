<script module lang="ts">
	/**
	 * Resolves once the page has loaded, its first paint is on screen, and the browser
	 * is idle. Mapbox is ~1.7 MB and takes seconds of main-thread time to start on a
	 * phone, so it waits until the farm list and its photos are showing. Chrome can
	 * paint for the first time after the load event, so load alone isn't enough.
	 * Never waits more than FIRST_PAINT_TIMEOUT_MS for the paint signal: it can be
	 * missing (old browsers, no PerformanceObserver) or never arrive (background tab).
	 * Never waits more than PAGE_LOAD_TIMEOUT_MS for the load event either: it needs every
	 * photo on the list page, which can take minutes on a slow connection.
	 */
	const FIRST_PAINT_TIMEOUT_MS = 3000;
	const PAGE_LOAD_TIMEOUT_MS = 5000;

	function afterPageLoad(): Promise<void> {
		return new Promise((resolve) => {
			let started = false;
			const idle = () => {
				if (started) return;
				started = true;
				if ('requestIdleCallback' in window)
					requestIdleCallback(() => resolve(), { timeout: 2000 });
				else setTimeout(resolve, 0);
			};
			const afterFirstPaint = () => {
				const painted = performance.getEntriesByName('first-contentful-paint').length > 0;
				if (
					painted ||
					typeof PerformanceObserver === 'undefined' ||
					!PerformanceObserver.supportedEntryTypes?.includes('paint')
				) {
					idle();
					return;
				}
				const observer = new PerformanceObserver((list) => {
					if (list.getEntriesByName('first-contentful-paint').length === 0) return;
					done();
				});
				const timer = setTimeout(() => done(), FIRST_PAINT_TIMEOUT_MS);
				function done() {
					clearTimeout(timer);
					observer.disconnect();
					idle();
				}
				try {
					observer.observe({ type: 'paint', buffered: true });
				} catch {
					done();
				}
			};
			if (document.readyState === 'complete') afterFirstPaint();
			else {
				const onLoad = () => {
					clearTimeout(loadTimer);
					afterFirstPaint();
				};
				const loadTimer = setTimeout(() => {
					window.removeEventListener('load', onLoad);
					afterFirstPaint();
				}, PAGE_LOAD_TIMEOUT_MS);
				window.addEventListener('load', onLoad, { once: true });
			}
		});
	}
</script>

<script lang="ts">
	import { mount, onMount, onDestroy, unmount, untrack } from 'svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import type { Map as MapboxMap, MapboxGeoJSONFeature, Popup } from 'mapbox-gl';

	import FarmDetailCard from '$lib/components/map/FarmDetailCard.svelte';
	import MapLegend from '$lib/components/map/MapLegend.svelte';
	import { MARKER_META, MARKER_TYPE_ORDER } from '$lib/constants/markers';
	import { farmsToGeoJSON } from '$lib/utils/farms-geojson';
	import type { PublicMapFarm } from '$lib/types/farm';

	import 'mapbox-gl/dist/mapbox-gl.css';

	interface Props {
		farms: PublicMapFarm[];
		selectedFarmId?: string | null;
		onSelectFarm?: (farm: PublicMapFarm | null) => void;
		onMapReady?: (map: MapboxMap) => void;
		selectionStyle?: 'popup' | 'highlight';
		/** Height (px) of anything covering the top or bottom of the map. */
		topInset?: number;
		bottomInset?: number;
	}

	let {
		farms,
		selectedFarmId = $bindable(null),
		onSelectFarm,
		onMapReady,
		selectionStyle = 'popup',
		topInset = 0,
		bottomInset = 0
	}: Props = $props();

	let mapContainer = $state<HTMLDivElement | null>(null);
	let map = $state<MapboxMap | null>(null);
	let missingToken = $state(false);
	let loadFailed = $state(false);
	let farmsSourceReady = $state(false);
	let mapSettled = $state(false);

	let mapboxgl: typeof import('mapbox-gl').default | null = null;
	let destroyed = false;
	let farmPopup: Popup | null = null;
	let farmPopupMount: ReturnType<typeof mount> | null = null;
	let farmPopupFarmId: string | null = null;
	let farmPopupMarker: string | null = null;

	// The Mapbox style has its own tiny "farm" icon, so ours need distinct names.
	const MARKER_IMAGE_PREFIX = 'mfsn-marker-';
	// Marker SVGs are 62px with a 50px circle, about the size of a mid-size cluster.
	const MARKER_SIZE = 62;
	const MARKER_SCALE = 1;
	// Drawn at 2x so markers stay sharp on high-density screens.
	const MARKER_PIXEL_RATIO = 2;
	// Clears the top of the marker.
	const POPUP_OFFSET = 32;
	const CLUSTER_MAX_ZOOM = 12;

	function clearFarmPopup() {
		if (farmPopupMount) {
			unmount(farmPopupMount);
			farmPopupMount = null;
		}
		farmPopup?.remove();
		farmPopup = null;
		farmPopupFarmId = null;
		farmPopupMarker = null;
	}

	function showFarmPopup(activeMap: MapboxMap, farm: PublicMapFarm) {
		if (!mapboxgl) return;
		const lngLat: [number, number] = [farm.location.lng, farm.location.lat];

		if (farmPopup && farmPopupFarmId === farm.id && farmPopupMarker === farm.markerType) {
			farmPopup.setLngLat(lngLat);
			return;
		}

		clearFarmPopup();

		const container = document.createElement('div');
		farmPopupMount = mount(FarmDetailCard, {
			target: container,
			props: {
				farm
			}
		});

		farmPopup = new mapboxgl.Popup({
			closeButton: false,
			closeOnClick: false,
			closeOnMove: false,
			offset: POPUP_OFFSET,
			anchor: 'bottom',
			maxWidth: 'none',
			className: 'farm-map-popup-container'
		})
			.setLngLat(lngLat)
			.setDOMContent(container)
			.addTo(activeMap);

		farmPopupFarmId = farm.id;
		farmPopupMarker = farm.markerType;
	}

	function findFarmById(id: string | undefined): PublicMapFarm | undefined {
		if (!id) return undefined;
		return farms.find((farm) => farm.id === id);
	}

	function rasterizeIcon(url: string): Promise<ImageData> {
		return new Promise((resolve, reject) => {
			const image = new Image();
			image.onload = () => {
				const size = MARKER_SIZE * MARKER_PIXEL_RATIO;
				const canvas = document.createElement('canvas');
				canvas.width = size;
				canvas.height = size;
				const context = canvas.getContext('2d');
				if (!context) {
					reject(new Error('Could not draw map marker'));
					return;
				}
				context.drawImage(image, 0, 0, size, size);
				resolve(context.getImageData(0, 0, size, size));
			};
			image.onerror = () => reject(new Error(`Could not load ${url}`));
			image.src = url;
		});
	}

	function loadMarkerIcons(activeMap: MapboxMap): Promise<boolean> {
		return Promise.all(
			MARKER_TYPE_ORDER.map(async (type) => {
				const image = await rasterizeIcon(MARKER_META[type].icon);
				const name = MARKER_IMAGE_PREFIX + type;
				if (!activeMap.hasImage(name))
					activeMap.addImage(name, image, { pixelRatio: MARKER_PIXEL_RATIO });
			})
		)
			.then(() => true)
			.catch(() => false);
	}

	function addFarmLayers(activeMap: MapboxMap, useIcons: boolean) {
		activeMap.addSource('farms', {
			type: 'geojson',
			data: farmsToGeoJSON(farms),
			cluster: true,
			clusterMaxZoom: CLUSTER_MAX_ZOOM,
			clusterRadius: 50
		});

		activeMap.addLayer({
			id: 'clusters',
			type: 'circle',
			source: 'farms',
			filter: ['has', 'point_count'],
			paint: {
				'circle-color': MARKER_META.farm.color,
				'circle-radius': ['step', ['get', 'point_count'], 18, 5, 22, 15, 28],
				'circle-stroke-width': 2,
				'circle-stroke-color': '#ffffff'
			}
		});

		activeMap.addLayer({
			id: 'cluster-count',
			type: 'symbol',
			source: 'farms',
			filter: ['has', 'point_count'],
			layout: {
				'text-field': ['get', 'point_count_abbreviated'],
				'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
				'text-size': 13
			},
			paint: {
				'text-color': '#ffffff'
			}
		});

		if (useIcons) {
			activeMap.addLayer({
				id: 'unclustered-point',
				type: 'symbol',
				source: 'farms',
				filter: ['!', ['has', 'point_count']],
				layout: {
					'icon-image': ['concat', MARKER_IMAGE_PREFIX, ['get', 'markerType']],
					'icon-size': MARKER_SCALE,
					'icon-allow-overlap': true,
					'icon-ignore-placement': true
				}
			});
		} else {
			activeMap.addLayer({
				id: 'unclustered-point',
				type: 'circle',
				source: 'farms',
				filter: ['!', ['has', 'point_count']],
				paint: {
					'circle-color': [
						'match',
						['get', 'markerType'],
						'farm',
						MARKER_META.farm.color,
						'market',
						MARKER_META.market.color,
						'csa',
						MARKER_META.csa.color,
						'pickup',
						MARKER_META.pickup.color,
						'farmstand',
						MARKER_META.farmstand.color,
						'foodhub',
						MARKER_META.foodhub.color,
						MARKER_META.farm.color
					],
					'circle-radius': 22,
					'circle-stroke-width': 2,
					'circle-stroke-color': '#ffffff'
				}
			});
		}

		if (selectionStyle === 'highlight') {
			activeMap.addLayer({
				id: 'selected-point',
				type: 'circle',
				source: 'farms',
				filter: ['==', ['get', 'id'], selectedFarmId ?? ''],
				paint: {
					'circle-color': 'rgba(0, 0, 0, 0)',
					'circle-radius': 27,
					'circle-stroke-width': 4,
					'circle-stroke-color': '#131927'
				}
			});
		}
	}

	function wireMapEvents(activeMap: MapboxMap) {
		activeMap.on('click', 'clusters', (event) => {
			const feature = event.features?.[0] as MapboxGeoJSONFeature | undefined;
			if (!feature || feature.geometry.type !== 'Point') return;

			const clusterId = feature.properties?.cluster_id;
			const source = activeMap.getSource('farms');
			if (clusterId === undefined || !source || source.type !== 'geojson') return;

			source.getClusterExpansionZoom(clusterId, (error, zoom) => {
				if (error || zoom === null || zoom === undefined) return;
				const coordinates = (feature.geometry as GeoJSON.Point).coordinates;
				activeMap.easeTo({ center: [coordinates[0], coordinates[1]], zoom });
			});
		});

		activeMap.on('click', 'unclustered-point', (event) => {
			const feature = event.features?.[0] as MapboxGeoJSONFeature | undefined;
			const farmId = feature?.properties?.id as string | undefined;
			const farm = findFarmById(farmId);
			if (!farm) return;

			selectedFarmId = farm.id;
			onSelectFarm?.(farm);
		});

		activeMap.on('mouseenter', 'clusters', () => {
			activeMap.getCanvas().style.cursor = 'pointer';
		});
		activeMap.on('mouseleave', 'clusters', () => {
			activeMap.getCanvas().style.cursor = '';
		});
		activeMap.on('mouseenter', 'unclustered-point', () => {
			activeMap.getCanvas().style.cursor = 'pointer';
		});
		activeMap.on('mouseleave', 'unclustered-point', () => {
			activeMap.getCanvas().style.cursor = '';
		});
	}

	onMount(async () => {
		const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
		if (!token) {
			missingToken = true;
			return;
		}

		await afterPageLoad();
		if (destroyed) return;

		try {
			mapboxgl = (await import('mapbox-gl')).default;
		} catch {
			// Chunk failed to download (offline, or a new deploy replaced it).
			loadFailed = true;
			return;
		}
		// The user may have navigated away while Mapbox was downloading.
		if (destroyed || !mapContainer) return;

		mapboxgl.accessToken = token;
		const instance = new mapboxgl.Map({
			container: mapContainer,
			style: 'mapbox://styles/mapbox/streets-v12',
			center: [-89.5, 32.8],
			zoom: 6.5,
			// mapbox-gl v3 defaults to a 3D globe when zoomed out and snaps to a flat map
			// around zoom 6, which is right where this map starts. Keep it flat at every zoom.
			projection: 'mercator',
			minZoom: 4
		});

		instance.addControl(new mapboxgl.NavigationControl(), 'bottom-right');

		instance.on('load', () => {
			void loadMarkerIcons(instance).then((useIcons) => {
				addFarmLayers(instance, useIcons);
				wireMapEvents(instance);
				farmsSourceReady = true;
				mapSettled = true;
			});
		});
		// A failure before 'load' (bad token, style unreachable) means it will never load;
		// stop the loader rather than spin forever.
		instance.on('error', () => {
			mapSettled = true;
		});

		map = instance;
		onMapReady?.(instance);
	});

	$effect(() => {
		if (!map || !farmsSourceReady) return;
		const source = map.getSource('farms');
		if (source && source.type === 'geojson') {
			source.setData(farmsToGeoJSON(farms));
		}
	});

	$effect(() => {
		if (!map || !farmsSourceReady || selectionStyle !== 'highlight') return;
		map.setFilter('selected-point', ['==', ['get', 'id'], selectedFarmId ?? '']);
	});

	$effect(() => {
		if (!map || !selectedFarmId) {
			clearFarmPopup();
			return;
		}

		const farm = findFarmById(selectedFarmId);
		if (!farm) {
			clearFarmPopup();
			return;
		}

		// Centers the farm in the part of the map that isn't covered.
		const offsetY = untrack(() => (topInset - bottomInset) / 2);
		map.flyTo({
			center: [farm.location.lng, farm.location.lat],
			zoom: Math.max(map.getZoom(), selectionStyle === 'highlight' ? CLUSTER_MAX_ZOOM + 1 : 11),
			offset: [0, offsetY],
			essential: true
		});

		if (selectionStyle === 'popup') {
			showFarmPopup(map, farm);
		}
	});

	onDestroy(() => {
		destroyed = true;
		clearFarmPopup();
		map?.remove();
		map = null;
	});
</script>

{#if missingToken || loadFailed}
	<div class="farm-map-error">
		<p>Map unavailable.</p>
	</div>
{:else}
	<div class="farm-map-canvas" bind:this={mapContainer}></div>
	<MapLegend />
	{#if !mapSettled}
		<!-- Covers just the map while Mapbox loads. On mobile, centered in the part of
		     the map the bottom sheet doesn't cover. -->
		<div class="farm-map-loading" style:padding-bottom="{bottomInset}px">
			<Spinner />
		</div>
	{/if}
{/if}
