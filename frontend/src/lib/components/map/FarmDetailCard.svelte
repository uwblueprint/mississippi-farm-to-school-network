<script lang="ts">
	import { MARKER_META } from '$lib/constants/markers';
	import { userLocation } from '$lib/state/geolocation.svelte';
	import type { FarmMarkerType, PublicMapFarm } from '$lib/types/farm';
	import { distanceInMiles, formatDistanceLabel } from '$lib/utils/distance';
	import { fallbackOnError, FALLBACK_THUMBNAIL } from '$lib/utils/farm-images';

	interface Props {
		farm: PublicMapFarm;
	}

	let { farm }: Props = $props();

	const MARKER_TAG_COLOR: Record<FarmMarkerType, string> = {
		farm: 'olive',
		market: 'tan',
		csa: 'purple',
		pickup: 'pink',
		farmstand: 'green',
		foodhub: 'gray'
	};

	const marker = $derived(MARKER_META[farm.markerType]);
	const distanceLabel = $derived(
		userLocation.coords
			? formatDistanceLabel(distanceInMiles(userLocation.coords, farm.location))
			: null
	);
</script>

<article class="farm-map-popup" aria-label="{farm.farm_name} details">
	<div class="farm-map-popup__image-wrap">
		<img
			class="farm-map-popup__image"
			src={farm.thumbnailUrl}
			alt=""
			onerror={fallbackOnError(FALLBACK_THUMBNAIL)}
		/>
		<span class="farm-map-popup__tag farm-tag farm-tag--{MARKER_TAG_COLOR[farm.markerType]}">
			{marker.label}
		</span>
	</div>
	{#if distanceLabel}
		<p class="farm-map-popup__distance">{distanceLabel}</p>
	{/if}
	<h2 class="farm-map-popup__title">{farm.farm_name}</h2>
	<p class="farm-map-popup__address">{farm.farm_address}</p>
	{#if farm.about_us}
		<p class="farm-map-popup__about">{farm.about_us}</p>
	{/if}
</article>
