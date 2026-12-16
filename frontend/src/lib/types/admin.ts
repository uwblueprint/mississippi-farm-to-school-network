import type { FarmStatus } from '$lib/types/farm';
import type { FormAnswers, FormVersion } from '$lib/types/form';

/** Mirrors the `Role` enum on the backend (`backend/types.ts`). */
export type UserRole = 'ADMIN' | 'FARMER';

export type PendingRequestType = 'NEW_APPLICATION' | 'UPDATED_APPLICATION' | 'DELETION_REQUEST';

export type PendingFarmDto = {
	id: string;
	owner_user_id: string;
	farm_name: string;
	about_us: string | null;
	primary_contact_name: string | null;
	farm_address: string;
	county: string;
	primary_email: string;
	primary_phone: string;
	website: string | null;
	social_media: Record<string, unknown> | null;
	cities_served: string[];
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
	market_sales_data: { market: string; times: string }[] | null;
	f2s_experience: string | null;
	delivery_details: string | null;
	minimum_order: string | number | null;
	farmers_markets: string | null;
	cover_photo: string | null;
	carousel_photos: string[];
	status: FarmStatus;
	was_previously_rejected: boolean;
	deletion_requested_at: string | null;
	deletion_approved_at: string | null;
	formVersion: FormVersion;
	answers: FormAnswers;
	createdAt: string;
	updatedAt: string;
	owner: {
		id: string;
		firstName: string | null;
		lastName: string | null;
		email: string;
		phone: string | null;
	} | null;
};

/** A farm awaiting admin review, plus the queue-specific request type. */
export type PendingRequest = {
	requestType: PendingRequestType;
	farm: PendingFarmDto;
};

export type RequestFilter = 'ALL' | PendingRequestType;

export type RequestSort = 'NEWEST' | 'OLDEST' | 'NAME_ASC';

export type RemovedFarmKind = 'ARCHIVED' | 'DELETED' | 'CHANGES_REQUESTED';

export type RemovedFarmDto = PendingFarmDto & {
	is_archived: boolean;
	deleted_at: string | null;
	deletion_reason: string | null;
};

/**
 * A farm shown on the Archived + Changes Requested page. A farm that is both deleted and archived
 * counts as DELETED; CHANGES_REQUESTED is a rejected farm awaiting resubmission.
 */
export type RemovedFarm = {
	kind: RemovedFarmKind;
	farm: RemovedFarmDto;
};

export type RemovedFarmFilter = 'ALL' | RemovedFarmKind;
