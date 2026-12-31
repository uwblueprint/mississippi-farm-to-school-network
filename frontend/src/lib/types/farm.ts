export type FarmStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'DELETED';

export type FarmMarkerType = 'farm' | 'market' | 'csa' | 'pickup' | 'farmstand' | 'foodhub';

export type FoodCategorySection =
	| 'Fruits and Vegetables'
	| 'Dairy and Eggs'
	| 'Herbs'
	| 'Meat'
	| 'Other';

export type FarmLocation = {
	lat: number;
	lng: number;
};

export type MarketSalesData = {
	market: string;
	times: string;
};

/**
 * Live farm shape for the map UI, aligned with backend FarmDTO.
 * `markerType`, `imageUrls`, and `thumbnailUrl` are adapter-derived for display.
 */
export type MapFarm = {
	id: string;
	owner_user_id: string;
	usda_farm_id: string | null;
	farm_name: string;
	about_us: string | null;
	primary_phone: string;
	primary_email: string;
	website: string | null;
	social_media: Record<string, unknown> | null;
	farm_address: string;
	county: string;
	cities_served: string[];
	location: FarmLocation;
	seasonal_products: string[];
	meat_products: string[];
	other_products: string[];
	seasonal_products_detail: string | null;
	dairy_eggs_detail: string | null;
	meat_products_detail: string | null;
	other_products_detail: string | null;
	growing_practices: string[];
	growing_practices_other: string | null;
	food_safety_certifications: string[];
	food_safety_other: string | null;
	farm_experiences: string[];
	farm_characteristics: string[];
	farm_to_school_sales: string[];
	location_type: string[];
	farmers_markets: string | null;
	primary_contact_name: string | null;
	minimum_order: string | null;
	market_sales_data: MarketSalesData[] | null;
	f2s_experience: string | null;
	delivery_details: string | null;
	cover_photo: string | null;
	carousel_photos: string[];
	status: FarmStatus;
	createdAt: string;
	updatedAt: string;
	/** Derived for map marker styling. */
	markerType: FarmMarkerType;
	/** Resolved display URLs (placeholders until Part E). */
	imageUrls: string[];
	thumbnailUrl: string;
};

/**
 * What the public farm map loads for every farm: all farm fields, but only the cover
 * photo's URL. The detail panel fetches the rest of a farm's photos when it's opened.
 */
export type PublicMapFarm = Omit<MapFarm, 'imageUrls'>;

export type FarmTag =
	| 'Mississippi Farm'
	| 'Farmers Market'
	| 'CSA Available'
	| 'Pickup'
	| 'Farm Stand'
	| 'Food Hub';
