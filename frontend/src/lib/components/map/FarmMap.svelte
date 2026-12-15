<script lang="ts">
	import { mount, onMount, onDestroy, unmount, untrack } from 'svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import mapboxgl from 'mapbox-gl';
	import type { Map as MapboxMap, MapboxGeoJSONFeature } from 'mapbox-gl';

	import FarmDetailCard from '$lib/components/map/FarmDetailCard.svelte';
	import MapLegend from '$lib/components/map/MapLegend.svelte';
	import { MARKER_META, MARKER_TYPE_ORDER } from '$lib/constants/markers';
	import { farmsToGeoJSON } from '$lib/utils/farms-geojson';
	import type { MapFarm } from '$lib/types/farm';

	import 'mapbox-gl/dist/mapbox-gl.css';

	interface Props {
		farms: MapFarm[];
		selectedFarmId?: string | null;
		onSelectFarm?: (farm: MapFarm | null) => void;
		onMapReady?: (map: MapboxMap) => void;
		selectionStyle?: 'popup' | 'highlight';
		bottomInset?: number;
	}

	let {
		farms,
		selectedFarmId = $bindable(null),
		onSelectFarm,
		onMapReady,
		selectionStyle = 'popup',
		bottomInset = 0
	}: Props = $props();

	let mapContainer = $state<HTMLDivElement | null>(null);
	let map = $state<MapboxMap | null>(null);
	let missingToken = $state(false);
	let farmsSourceReady = $state(false);
	let mapSettled = $state(false);

	let farmPopup: mapboxgl.Popup | null = null;
	let farmPopupMount: ReturnType<typeof mount> | null = null;
	let farmPopupFarmId: string | null = null;
	let farmPopupMarker: string | null = null;

	const POPUP_OFFSET = 18;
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

	function showFarmPopup(activeMap: MapboxMap, farm: MapFarm) {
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

	function findFarmById(id: string | undefined): MapFarm | undefined {
		if (!id) return undefined;
		return farms.find((farm) => farm.id === id);
	}

	function rasterizeIcon(url: string): Promise<ImageData> {
		return new Promise((resolve, reject) => {
			const image = new Image();
			image.onload = () => {
				const size = 62;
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
				if (!activeMap.hasImage(type)) activeMap.addImage(type, image);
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
					'icon-image': ['get', 'markerType'],
					'icon-size': 0.5,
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
					'circle-radius': 10,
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
					'circle-radius': 15,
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

	onMount(() => {
		const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
		if (!token) {
			missingToken = true;
			return;
		}

		if (!mapContainer) return;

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

		const inset = untrack(() => bottomInset);
		map.flyTo({
			center: [farm.location.lng, farm.location.lat],
			zoom: Math.max(map.getZoom(), selectionStyle === 'highlight' ? CLUSTER_MAX_ZOOM + 1 : 11),
			offset: [0, -inset / 2],
			essential: true
		});

		if (selectionStyle === 'popup') {
			showFarmPopup(map, farm);
		}
	});

	onDestroy(() => {
		clearFarmPopup();
		map?.remove();
		map = null;
	});
</script>

{#if missingToken}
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
