/**
 * Fields the public farm map loads for every farm (see PublicMapFarm). Of the photos,
 * only the cover photo's URL is included: each photo URL is signed per request, so the
 * detail panel fetches a farm's other photos when it's opened.
 */
export const FARM_FIELDS = `
	id
	owner_user_id
	usda_farm_id
	farm_name
	about_us
	primary_contact_name
	primary_phone
	primary_email
	website
	social_media
	farm_address
	county
	cities_served
	location { lat lng }
	seasonal_products
	meat_products
	other_products
	seasonal_products_detail
	dairy_eggs_detail
	meat_products_detail
	other_products_detail
	growing_practices
	growing_practices_other
	food_safety_certifications
	food_safety_other
	farm_experiences
	farm_characteristics
	farm_to_school_sales
	location_type
	farmers_markets
	minimum_order
	market_sales_data { market times }
	f2s_experience
	delivery_details
	cover_photo
	carousel_photos
	primary_thumbnail_url
	status
	createdAt
	updatedAt
`;

export const FARMS_QUERY = `
	query Farms {
		farms {
			${FARM_FIELDS}
		}
	}
`;
