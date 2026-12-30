import type { FarmMarkerType, FarmTag, MapFarm } from '$lib/types/farm';
import {
	decodeCategoryDetails,
	expandProductCategories,
	seasonalDetailSources,
	type CategoryDetailOptions
} from '$lib/utils/product-details';

const TAG_COLOR_CLASS: Record<FarmTag, string> = {
	'Mississippi Farm': 'olive',
	'Farmers Market': 'tan',
	'CSA Available': 'purple',
	Pickup: 'pink',
	'Farm Stand': 'green',
	'Food Hub': 'gray'
};

export function getTagColor(tag: FarmTag): string {
	return TAG_COLOR_CLASS[tag] ?? 'gray';
}

/** "CSA Available" was called "CSA Farms"; farms saved before the rename keep the old name. */
const OLD_LOCATION_NAMES: Record<string, FarmTag> = { 'CSA Farms': 'CSA Available' };

export function getFarmTags(farm: Pick<MapFarm, 'location_type'>): FarmTag[] {
	const tags = (farm.location_type ?? []).map((tag) => OLD_LOCATION_NAMES[tag] ?? tag);
	return [...new Set(tags)] as FarmTag[];
}

/** Location types to show on a farm's card. Farms that haven't answered show as a Mississippi Farm. */
export function getLocationLabels(farm: Pick<MapFarm, 'location_type'>): FarmTag[] {
	const tags = getFarmTags(farm);
	return tags.length > 0 ? tags : ['Mississippi Farm'];
}

const LOCATION_MARKER: Record<FarmTag, FarmMarkerType> = {
	'Mississippi Farm': 'farm',
	'Farmers Market': 'market',
	'CSA Available': 'csa',
	Pickup: 'pickup',
	'Farm Stand': 'farmstand',
	'Food Hub': 'foodhub'
};

function isFarmTag(value: string): value is FarmTag {
	return value in LOCATION_MARKER;
}

/**
 * Mississippi Farm wins when a farm has several location types.
 * A single active location filter shows that type's marker instead.
 * A farm with only one location type uses that marker even with no filter.
 */
export function getMarkerType(
	farm: Pick<MapFarm, 'location_type'>,
	activeLocationTypes: readonly string[] = []
): FarmMarkerType {
	// getFarmTags maps old names (e.g. "CSA Farms"), so those farms keep their marker.
	const selected = getFarmTags(farm).filter(isFarmTag);

	if (activeLocationTypes.length === 1) {
		const filtered = activeLocationTypes[0];
		if (filtered && isFarmTag(filtered) && selected.includes(filtered)) {
			return LOCATION_MARKER[filtered];
		}
	}

	const only = selected[0];
	if (selected.length === 1 && only) return LOCATION_MARKER[only];
	return 'farm';
}

export type ProductRow = {
	icon: string;
	section: string;
	items: string[];
};

const PRODUCT_ICONS: Record<string, string> = {
	Fruits: '/images/map/foodIcons/fruitIcon.svg',
	Vegetables: '/images/map/foodIcons/vegetableIcon.svg',
	Dairy: '/images/map/foodIcons/dairyIcon.svg',
	Eggs: '/images/map/foodIcons/eggIcon.svg',
	Herbs: '/images/map/foodIcons/herbsIcon.svg',
	Beef: '/images/map/foodIcons/beefIcon.svg',
	Poultry: '/images/map/foodIcons/poultryIcon.svg',
	Fish: '/images/map/foodIcons/fishIcon.svg',
	Honey: '/images/map/foodIcons/honeyIcon.svg',
	Mushrooms: '/images/map/foodIcons/mushroomIcon.svg',
	Flowers: '/images/map/foodIcons/flowerIcon.svg',
	'Seedlings & Plants': '/images/map/foodIcons/seedlingIcon.svg',
	Grains: '/images/map/foodIcons/grainsIcon.svg',
	'Value-Added Products': '/images/map/foodIcons/valueAddedIcon.svg',
	Other: '/images/map/foodIcons/otherIcon.svg'
};

function productRows(
	categories: string[] | null | undefined,
	detail: string | null | undefined,
	iconFor: (category: string) => string,
	options?: CategoryDetailOptions
): ProductRow[] {
	const selected = expandProductCategories(categories);
	const notes = decodeCategoryDetails(detail, selected, options);
	return selected.map((section) => ({
		icon: iconFor(section),
		section,
		items: [notes[section]?.trim() || section]
	}));
}

export function getFarmProducts(
	farm: Pick<
		MapFarm,
		| 'seasonal_products'
		| 'meat_products'
		| 'other_products'
		| 'seasonal_products_detail'
		| 'dairy_eggs_detail'
		| 'meat_products_detail'
		| 'other_products_detail'
	>
): ProductRow[] {
	const iconFor = (otherIcon: string) => (section: string) =>
		section === 'Other' ? otherIcon : (PRODUCT_ICONS[section] ?? otherIcon);
	const { produce, dairyEggs } = seasonalDetailSources(farm);
	return [
		...productRows(
			produce.categories,
			produce.detail,
			iconFor(PRODUCT_ICONS.Other),
			produce.options
		),
		...productRows(
			dairyEggs.categories,
			dairyEggs.detail,
			iconFor(PRODUCT_ICONS.Dairy),
			dairyEggs.options
		),
		...productRows(farm.meat_products, farm.meat_products_detail, iconFor(PRODUCT_ICONS.Beef)),
		...productRows(farm.other_products, farm.other_products_detail, iconFor(PRODUCT_ICONS.Other))
	];
}
