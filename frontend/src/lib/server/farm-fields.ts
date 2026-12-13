/** FarmDTO fields the public farm map needs (see FarmDto in $lib/utils/farm-adapter). */
export const FARM_FIELDS = `
	id
	owner_user_id
	usda_farm_id
	farm_name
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
	meat_products_detail
	other_products_detail
	growing_practices
	food_safety_certifications
	farm_experiences
	farm_characteristics
	farm_to_school_sales
	market_sales_data { market times }
	f2s_experience
	delivery_details
	cover_photo
	carousel_photos
	images { id index url contentType }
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
