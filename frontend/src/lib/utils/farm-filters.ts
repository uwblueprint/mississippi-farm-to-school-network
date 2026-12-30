import { MEAT_PRODUCTS, OTHER_PRODUCTS, SEASONAL_PRODUCTS } from '$lib/constants/farmOptions';
import { INTEREST_ECE, INTEREST_K12 } from '$lib/utils/admin-farms';
import type { GeolocationStatus } from '$lib/state/geolocation.svelte';
import { distanceInMiles } from '$lib/utils/distance';
import { getFarmProducts, getLocationLabels } from '$lib/utils/farm-tags';
import type { FarmLocation, FarmTag, PublicMapFarm } from '$lib/types/farm';

export type FarmFilters = {
	maxDistance: number | null;
	/** Activity tags. Shown under the Location Type menu. */
	locationTypes: FarmTag[];
	products: string[];
	/** School and early-care interests. Shown under the Tags menu. */
	tags: string[];
};

export type FarmSortKey = 'name-asc' | 'name-desc' | 'distance';

export type FilterOption<T extends string | number = string> = { value: T; label: string };

export function emptyFarmFilters(): FarmFilters {
	return {
		maxDistance: null,
		locationTypes: [],
		products: [],
		tags: []
	};
}

/** Stable empty filters object for spreads in mobile clear-all. */
export const EMPTY_FARM_FILTERS: FarmFilters = emptyFarmFilters();

export const DISTANCE_OPTIONS: FilterOption<number>[] = [10, 25, 50, 100].map((miles) => ({
	value: miles,
	label: `Within ${miles} miles`
}));

const ACTIVITY_TAGS: FarmTag[] = [
	'Mississippi Farm',
	'Farmers Market',
	'CSA Available',
	'Pickup',
	'Farm Stand',
	'Food Hub'
];

/** Location Type opens the activity tags. Tags opens school and ECE interest. */
export const LOCATION_TYPE_OPTIONS: FilterOption<FarmTag>[] = ACTIVITY_TAGS.map((tag) => ({
	value: tag,
	label: tag
}));

export const TAG_OPTIONS: FilterOption[] = [
	{ value: INTEREST_K12, label: 'K-12 Schools' },
	{ value: INTEREST_ECE, label: 'Early Care and Education' }
];

const PRODUCT_LABELS = [
	...SEASONAL_PRODUCTS,
	...MEAT_PRODUCTS.filter((product) => product !== 'Other'),
	...OTHER_PRODUCTS
];

export const PRODUCT_OPTIONS: FilterOption[] = PRODUCT_LABELS.map((product) => ({
	value: product,
	label: product === 'Other' ? 'Other Products' : product
}));

export const SORT_OPTIONS: FilterOption<FarmSortKey>[] = [
	{ value: 'distance', label: 'Distance' },
	{ value: 'name-asc', label: 'Name (A–Z)' },
	{ value: 'name-desc', label: 'Name (Z–A)' }
];

export function getLocationNote(status: GeolocationStatus): string | undefined {
	switch (status) {
		case 'granted':
			return undefined;
		case 'denied':
			return 'Allow location access in your browser to filter and sort by distance.';
		case 'unavailable':
			return "Your browser doesn't support location, so distance can't be used.";
		case 'failed':
			return "We couldn't find your location. Reload the page to try again.";
		default:
			return 'Waiting for your location…';
	}
}

export function toggleSelection<T>(selected: T[], value: T, multiple: boolean): T[] {
	if (selected.includes(value)) return selected.filter((item) => item !== value);
	return multiple ? [...selected, value] : [value];
}

export function hasActiveFilters(filters: FarmFilters): boolean {
	return (
		filters.maxDistance !== null ||
		filters.locationTypes.length > 0 ||
		filters.products.length > 0 ||
		filters.tags.length > 0
	);
}

function matchesAny<T>(selected: T[], farmValues: T[]): boolean {
	return selected.length === 0 || selected.some((value) => farmValues.includes(value));
}

export function filterFarms(
	farms: PublicMapFarm[],
	filters: FarmFilters,
	userCoords: FarmLocation | null
): PublicMapFarm[] {
	return farms.filter((farm) => {
		if (
			filters.maxDistance !== null &&
			userCoords &&
			distanceInMiles(userCoords, farm.location) > filters.maxDistance
		) {
			return false;
		}

		return (
			matchesAny(filters.locationTypes, getLocationLabels(farm)) &&
			matchesAny(
				filters.products,
				getFarmProducts(farm).map((row) => row.section)
			) &&
			matchesAny(filters.tags, farm.farm_to_school_sales ?? [])
		);
	});
}

const byName = (a: PublicMapFarm, b: PublicMapFarm) =>
	a.farm_name.localeCompare(b.farm_name, undefined, { sensitivity: 'base' });

/** Ignores case, accents and punctuation, so "belles barn" finds "Belle's Barn". */
function normalizeForSearch(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[\u0300-\u036f'’]/g, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

/** Farms whose name contains every searched word; names starting with the search come first. */
export function searchFarmsByName(
	farms: PublicMapFarm[],
	search: string,
	limit: number
): PublicMapFarm[] {
	const query = normalizeForSearch(search);
	if (!query) return [];

	const words = query.split(' ');
	const startsWithQuery = (farm: PublicMapFarm) =>
		normalizeForSearch(farm.farm_name).startsWith(query);

	return farms
		.filter((farm) => {
			const name = normalizeForSearch(farm.farm_name);
			return words.every((word) => name.includes(word));
		})
		.sort((a, b) => Number(startsWithQuery(b)) - Number(startsWithQuery(a)) || byName(a, b))
		.slice(0, limit);
}

function milesFrom(userCoords: FarmLocation, farm: PublicMapFarm): number {
	const location = farm.location;
	if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
		return Number.POSITIVE_INFINITY;
	}
	return distanceInMiles(userCoords, location);
}

export function sortFarms(
	farms: PublicMapFarm[],
	sortKey: FarmSortKey | null,
	userCoords: FarmLocation | null
): PublicMapFarm[] {
	const sorted = [...farms];

	switch (sortKey) {
		case 'name-asc':
			return sorted.sort(byName);
		case 'name-desc':
			return sorted.sort((a, b) => byName(b, a));
		case 'distance':
			if (!userCoords) return sorted.sort(byName);
			return sorted.sort((a, b) => milesFrom(userCoords, a) - milesFrom(userCoords, b));
		default:
			return sorted;
	}
}
