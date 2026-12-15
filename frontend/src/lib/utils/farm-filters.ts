import { INTEREST_ECE, INTEREST_K12 } from '$lib/utils/admin-farms';
import type { GeolocationStatus } from '$lib/state/geolocation.svelte';
import { distanceInMiles } from '$lib/utils/distance';
import { getFarmProducts, getFarmTags } from '$lib/utils/farm-tags';
import type { FarmLocation, FarmTag, FoodCategorySection, PublicMapFarm } from '$lib/types/farm';

export type FarmFilters = {
	maxDistance: number | null;
	institutionTypes: string[];
	products: FoodCategorySection[];
	tags: FarmTag[];
};

export type FarmSortKey = 'name-asc' | 'name-desc' | 'distance';

export type FilterOption<T extends string | number = string> = { value: T; label: string };

export const EMPTY_FARM_FILTERS: FarmFilters = {
	maxDistance: null,
	institutionTypes: [],
	products: [],
	tags: []
};

export const DISTANCE_OPTIONS: FilterOption<number>[] = [10, 25, 50, 100].map((miles) => ({
	value: miles,
	label: `Within ${miles} miles`
}));

export const PROCESSING_INSTITUTION = 'Processing';

export const INSTITUTION_TYPE_OPTIONS: FilterOption[] = [
	{ value: INTEREST_K12, label: 'K-12 Schools' },
	{ value: INTEREST_ECE, label: 'Early Care and Education' },
	{ value: PROCESSING_INSTITUTION, label: 'Processing' }
];

export const PRODUCT_OPTIONS: FilterOption<FoodCategorySection>[] = [
	{ value: 'Fruits and Vegetables', label: 'Fruits and Vegetables' },
	{ value: 'Dairy and Eggs', label: 'Dairy and Eggs' },
	{ value: 'Herbs', label: 'Herbs' },
	{ value: 'Meat', label: 'Meat' },
	{ value: 'Other', label: 'Other Products' }
];

export const TAG_OPTIONS: FilterOption<FarmTag>[] = (
	['CSA Pickup Location', 'CSA Available', 'Farmers Market', 'Field Trips'] as FarmTag[]
).map((tag) => ({ value: tag, label: tag }));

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
		filters.institutionTypes.length > 0 ||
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

		const institutionValues = [
			...(farm.farm_to_school_sales ?? []),
			...(getFarmTags(farm).includes('Processing') ? [PROCESSING_INSTITUTION] : [])
		];

		return (
			matchesAny(filters.institutionTypes, institutionValues) &&
			matchesAny(
				filters.products,
				getFarmProducts(farm).map((row) => row.section)
			) &&
			matchesAny(filters.tags, getFarmTags(farm))
		);
	});
}

const byName = (a: PublicMapFarm, b: PublicMapFarm) =>
	a.farm_name.localeCompare(b.farm_name, undefined, { sensitivity: 'base' });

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
			return sorted.sort(
				(a, b) => distanceInMiles(userCoords, a.location) - distanceInMiles(userCoords, b.location)
			);
		default:
			return sorted;
	}
}
