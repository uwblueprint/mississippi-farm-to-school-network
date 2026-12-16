import type { FarmMarkerType, FarmTag, MapFarm } from '$lib/types/farm';
import { decodeCategoryDetails, expandProductCategories } from '$lib/utils/product-details';

const TAG_COLOR_CLASS: Record<FarmTag, string> = {
	'Mississippi Farm': 'olive',
	'Farmers Market': 'tan',
	'CSA Farms': 'purple',
	Pickup: 'pink',
	'Farm Stand': 'green',
	'Food Hub': 'gray'
};

export function getTagColor(tag: FarmTag): string {
	return TAG_COLOR_CLASS[tag] ?? 'gray';
}

export function getFarmTags(farm: Pick<MapFarm, 'location_type'>): FarmTag[] {
	return (farm.location_type ?? []) as FarmTag[];
}

/** Location types to show on a farm's card. Farms that haven't answered show as a Mississippi Farm. */
export function getLocationLabels(farm: Pick<MapFarm, 'location_type'>): FarmTag[] {
	const tags = getFarmTags(farm);
	return tags.length > 0 ? tags : ['Mississippi Farm'];
}

const LOCATION_MARKER: Record<FarmTag, FarmMarkerType> = {
	'Mississippi Farm': 'farm',
	'Farmers Market': 'market',
	'CSA Farms': 'csa',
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
	const selected = (farm.location_type ?? []).filter(isFarmTag);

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
	iconFor: (category: string) => string
): ProductRow[] {
	const selected = expandProductCategories(categories);
	const notes = decodeCategoryDetails(detail, selected);
	return selected.map((section) => ({
		icon: iconFor(section),
		section,
		items: [notes[section]?.trim() || section]
	}));
}

const PRODUCE_CATEGORIES = new Set(['Fruits', 'Vegetables', 'Herbs']);
const DAIRY_EGG_CATEGORIES = new Set(['Dairy', 'Eggs']);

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
	const seasonal = expandProductCategories(farm.seasonal_products);
	const hasProduce = seasonal.some((section) => PRODUCE_CATEGORIES.has(section));
	// Older farms had one notes field for all seasonal products, so a farm with
	// only dairy or eggs has its notes there.
	const dairyEggsDetail =
		farm.dairy_eggs_detail || (hasProduce ? null : farm.seasonal_products_detail);
	return [
		...productRows(
			seasonal.filter((section) => PRODUCE_CATEGORIES.has(section)),
			farm.seasonal_products_detail,
			iconFor(PRODUCT_ICONS.Other)
		),
		...productRows(
			seasonal.filter((section) => DAIRY_EGG_CATEGORIES.has(section)),
			dairyEggsDetail,
			iconFor(PRODUCT_ICONS.Dairy)
		),
		...productRows(farm.meat_products, farm.meat_products_detail, iconFor(PRODUCT_ICONS.Beef)),
		...productRows(farm.other_products, farm.other_products_detail, iconFor(PRODUCT_ICONS.Other))
	];
}
