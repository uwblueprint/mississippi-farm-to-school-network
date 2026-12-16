<script lang="ts">
	import { userLocation } from '$lib/state/geolocation.svelte';
	import type { PublicMapFarm } from '$lib/types/farm';
	import { distanceInMiles, formatDistanceLabel } from '$lib/utils/distance';
	import { fallbackOnError, FALLBACK_THUMBNAIL } from '$lib/utils/farm-images';
	import { getFarmTags, getTagColor } from '$lib/utils/farm-tags';

	interface Props {
		farm: PublicMapFarm;
		selected?: boolean;
		/** Load right away (cards on the current list page). */
		eager?: boolean;
		/** Ask the browser to fetch this thumb sooner (first few above-the-fold cards). */
		lcp?: boolean;
		onSelect?: (farm: PublicMapFarm) => void;
	}

	let { farm, selected = false, eager = false, lcp = false, onSelect }: Props = $props();

	const tags = $derived(getFarmTags(farm));
	const distanceLabel = $derived(
		userLocation.coords
			? formatDistanceLabel(distanceInMiles(userLocation.coords, farm.location))
			: null
	);
</script>

<button
	type="button"
	class="farm-list-item"
	class:farm-list-item--selected={selected}
	onclick={() => onSelect?.(farm)}
>
	<img
		class="farm-list-item__thumb"
		src={farm.thumbnailUrl}
		alt=""
		loading={eager ? 'eager' : 'lazy'}
		fetchpriority={lcp ? 'high' : undefined}
		onerror={fallbackOnError(FALLBACK_THUMBNAIL)}
	/>
	<div class="farm-list-item__content">
		{#if distanceLabel}
			<p class="farm-list-item__distance">{distanceLabel}</p>
		{/if}
		<h3 class="farm-list-item__name">{farm.farm_name}</h3>
		{#if farm.about_us}
			<p class="farm-list-item__about">{farm.about_us}</p>
		{/if}
		<p class="farm-list-item__address">{farm.farm_address}</p>
		<div class="farm-list-item__tags">
			{#each tags as tag (tag)}
				<span class="farm-tag farm-tag--{getTagColor(tag)}">{tag}</span>
			{/each}
		</div>
	</div>
</button>
