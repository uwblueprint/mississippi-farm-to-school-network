import type { PublicMapFarm } from '$lib/types/farm';
import { getMarkerType } from '$lib/utils/farm-tags';
import { FALLBACK_THUMBNAIL } from '$lib/utils/farm-images';

/** FarmDTO fields returned by `/api/farms` (see FARM_FIELDS). */
export type FarmDto = Omit<PublicMapFarm, 'markerType' | 'thumbnailUrl'> & {
	/** Signed URL of the cover photo's small copy, or null when the farm has no photos. */
	primary_thumbnail_url: string | null;
};

/** Normalize API FarmDTO JSON into PublicMapFarm (adds marker + cover thumbnail). */
export function farmDtoToMapFarm(dto: FarmDto): PublicMapFarm {
	const farm: PublicMapFarm = {
		id: dto.id,
		owner_user_id: dto.owner_user_id,
		usda_farm_id: dto.usda_farm_id,
		farm_name: dto.farm_name,
		primary_phone: dto.primary_phone,
		primary_email: dto.primary_email,
		website: dto.website,
		social_media: dto.social_media,
		farm_address: dto.farm_address,
		county: dto.county,
		cities_served: dto.cities_served ?? [],
		location: dto.location,
		seasonal_products: dto.seasonal_products ?? [],
		meat_products: dto.meat_products ?? [],
		other_products: dto.other_products ?? [],
		seasonal_products_detail: dto.seasonal_products_detail,
		meat_products_detail: dto.meat_products_detail,
		other_products_detail: dto.other_products_detail,
		growing_practices: dto.growing_practices ?? [],
		food_safety_certifications: dto.food_safety_certifications ?? [],
		farm_experiences: dto.farm_experiences ?? [],
		farm_characteristics: dto.farm_characteristics ?? [],
		farm_to_school_sales: dto.farm_to_school_sales ?? [],
		market_sales_data: dto.market_sales_data,
		f2s_experience: dto.f2s_experience,
		delivery_details: dto.delivery_details,
		csa_pickup_spots: dto.csa_pickup_spots ?? null,
		csa_pickup_hours: dto.csa_pickup_hours ?? null,
		processing_abilities: dto.processing_abilities ?? null,
		cover_photo: dto.cover_photo,
		carousel_photos: dto.carousel_photos ?? [],
		status: dto.status,
		createdAt: dto.createdAt,
		updatedAt: dto.updatedAt,
		markerType: 'farm',
		thumbnailUrl: dto.primary_thumbnail_url ?? FALLBACK_THUMBNAIL
	};

	farm.markerType = getMarkerType(farm);
	return farm;
}
