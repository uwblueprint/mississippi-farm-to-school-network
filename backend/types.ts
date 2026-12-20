import type {
  GrowingPractice,
  LocationType,
  SeasonalProduct,
  MeatProduct,
  OtherProduct,
  FoodSafetyCertification,
  FarmExperience,
  FarmCharacteristic,
  FarmToSchoolSale,
} from '@/constants/farmOptions';

export type NodemailerConfig = {
  service: 'gmail';
  auth: {
    type: 'OAuth2';
    user: string;
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  };
};

export type EmailActionButton = {
  label: string;
  href: string;
};

export type EmailTextPart = string | { bold: string };
export type EmailParagraph = EmailTextPart[];

export type EmailChangeEntry = {
  field: string;
  previous: string;
  current: string;
};

export type EmailTemplateData = {
  title?: string;
  body?: string;
  paragraphs?: EmailParagraph[];
  paragraphsAfterReason?: EmailParagraph[];
  closingText?: string;
  actionButton?: EmailActionButton;
  previewText?: string;
  footerText?: string;
  brandName?: string;
  recipientName?: string;
  reasonText?: string;
  ctaText?: string;
  ctaUrl?: string;
  isFarmerEmail?: boolean;
  /** Rendered as a real list in EmailLayout, not embedded as HTML in `body`. */
  changes?: EmailChangeEntry[];
};

export type EmailServiceOptions = {
  brandName?: string;
  brandUrl?: string;
  supportEmail?: string;
};

export enum FarmStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  DELETED = 'DELETED',
}

export enum Role {
  ADMIN = 'ADMIN',
  FARMER = 'FARMER',
}

export type Token = {
  accessToken: string;
  refreshToken: string;
};

export type UserDTO = {
  id: string;
  firebase_uid: string;
  email: string;
  role: Role;
  is_verified: boolean;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
};

export type CreateUserDTO = {
  email: string;
  role: Role;
  password?: string;
  /** Mark the email as already verified (Firebase Auth and the user doc). Defaults to false. */
  emailVerified?: boolean;
  firstName?: string;
  lastName?: string;
  phone?: string;
};

export type FarmerAccountResult = {
  user: UserDTO;
  /**
   * True when the farmer has no password they know yet: the account was just created, or
   * nobody has ever signed in to it. They need a set-password link instead of a sign-in link.
   */
  needsPasswordSetup: boolean;
};

export type CreateFarmForFarmerResult = {
  farm: FarmDTO;
  /** False when the farm was created but the farmer's email could not be sent. */
  emailSent: boolean;
  needsPasswordSetup: boolean;
};

export type UpdateUserDTO = {
  email: string;
  role: Role;
  firstName?: string;
  lastName?: string;
  phone?: string;
};

export type CompleteUserProfileInput = {
  firebase_uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
};

export type UpdateMyProfileInput = {
  firstName: string;
  lastName?: string | null;
  phone?: string | null;
};

export type RegisterUserDTO = {
  email: string;
  password: string;
};

export type LocationDTO = {
  lat: number;
  lng: number;
};

export type GeoJSONPointDTO = {
  type: 'Point';
  coordinates: [number, number];
};

export type FarmDTO = {
  id: string;
  owner_user_id: string;
  usda_farm_id: string | null;
  farm_name: string;
  about_us: string | null;
  primary_contact_name: string | null;
  primary_phone: string;
  primary_email: string;
  website: string | null;
  social_media: Record<string, unknown> | null;
  farm_address: string;
  county: string;
  cities_served: string[];
  location: LocationDTO;
  seasonal_products: SeasonalProduct[];
  meat_products: MeatProduct[];
  other_products: OtherProduct[];
  seasonal_products_detail: string | null;
  dairy_eggs_detail: string | null;
  meat_products_detail: string | null;
  other_products_detail: string | null;
  growing_practices: GrowingPractice[];
  growing_practices_other: string | null;
  food_safety_certifications: FoodSafetyCertification[];
  food_safety_other: string | null;
  farm_experiences: FarmExperience[];
  farm_characteristics: FarmCharacteristic[];
  farm_to_school_sales: FarmToSchoolSale[];
  location_type: LocationType[];
  market_sales_data: { market: string; times: string }[] | null;
  f2s_experience: string | null;
  minimum_order: string | null;
  farmers_markets: string | null;
  delivery_details: string | null;
  cover_photo: string | null;
  carousel_photos: string[];
  status: FarmStatus;
  is_archived: boolean;
  // True once the farm has ever been rejected, even after a later resubmission
  // or approval. Used to distinguish a first-time application from a resubmitted
  // one — createdAt/updatedAt differ on any edit, not just a post-rejection one.
  was_previously_rejected: boolean;
  // Set when the farm is soft-deleted (status DELETED); cleared on restore.
  deleted_at: string | null;
  deletion_reason: string | null;
  // Set while the owner's deletion request awaits admin review. The farm keeps
  // its status (and its map listing) until an admin approves the deletion.
  deletion_requested_at: string | null;
  // Set when an admin approves the deletion; the farm is soft-deleted (status DELETED) at the same time.
  deletion_approved_at: string | null;
  formVersionId: string;
  answers: FormAnswers;
  createdAt: string;
  updatedAt: string;
};

export type FarmSnapshotDTO = Omit<FarmDTO, 'location'> & {
  location: GeoJSONPointDTO;
};

export enum FarmRejectionResolutionType {
  RESUBMITTED = 'RESUBMITTED',
  APPROVED = 'APPROVED',
  WITHDRAWN = 'WITHDRAWN',
}

export type FarmRejectionDTO = {
  id: string;
  farm_id: string;
  rejected_by_user_id: string;
  rejection_reason: string;
  farm_snapshot: FarmSnapshotDTO;
  farm_snapshot_updated_at: string;
  created_at: string;
  resolved_at: string | null;
  resolution_type: FarmRejectionResolutionType | null;
};

export enum FormQuestionType {
  TEXT = 'TEXT',
  TEXTAREA = 'TEXTAREA',
  NUMBER = 'NUMBER',
  URL = 'URL',
  CHECKBOX = 'CHECKBOX',
  LOCKED = 'LOCKED',
}

export enum LockedFormField {
  USDA_FARM_ID = 'USDA_FARM_ID',
  FARM_NAME = 'FARM_NAME',
  FARM_ADDRESS = 'FARM_ADDRESS',
  COUNTY = 'COUNTY',
  PRIMARY_PHONE = 'PRIMARY_PHONE',
  PRIMARY_EMAIL = 'PRIMARY_EMAIL',
  PHOTOS = 'PHOTOS',
}

export type FormOption = {
  id: string;
  label: string;
};

export type FormCondition = {
  questionId: string;
  optionIds: string[];
};

export type FormQuestion = {
  id: string;
  type: FormQuestionType;
  label: string;
  required: boolean;
  placeholder: string | null;
  helpText: string | null;
  options: FormOption[];
  exclusiveOptionId: string | null;
  showIf: FormCondition | null;
  lockedField: LockedFormField | null;
};

export type FormSection = {
  id: string;
  title: string;
  questions: FormQuestion[];
};

export type FormVersionDTO = {
  id: string;
  version: number;
  sections: FormSection[];
  createdBy: string | null;
  createdAt: string;
};

export type FormAnswerValue = string | number | string[] | null;
export type FormAnswers = Record<string, FormAnswerValue>;

export type CreateFarmInput = {
  usda_farm_id: string;
  farm_name: string;
  primary_phone: string;
  primary_email: string;
  farm_address: string;
  county: string;
  location: LocationDTO;
  cities_served?: string[];
  cover_photo?: string;
  carousel_photos?: string[];
  formVersionId: string;
  answers: FormAnswers;
};

export type AuthDTO = Token & UserDTO;

export enum SignUpMethod {
  PASSWORD = 'PASSWORD',
  GOOGLE = 'GOOGLE',
}

export type UpdateFarmInput = {
  usda_farm_id?: string;
  farm_name?: string;
  primary_phone?: string;
  primary_email?: string;
  website?: string;
  social_media?: Record<string, unknown>;
  farm_address?: string;
  county?: string;
  cities_served?: string[];
  location?: LocationDTO;
  seasonal_products?: SeasonalProduct[];
  meat_products?: MeatProduct[];
  other_products?: OtherProduct[];
  seasonal_products_detail?: string;
  dairy_eggs_detail?: string | null;
  meat_products_detail?: string;
  other_products_detail?: string;
  growing_practices?: GrowingPractice[];
  growing_practices_other?: string | null;
  food_safety_certifications?: FoodSafetyCertification[];
  food_safety_other?: string | null;
  farm_experiences?: FarmExperience[];
  farm_characteristics?: FarmCharacteristic[];
  farm_to_school_sales?: FarmToSchoolSale[];
  market_sales_data?: { market: string; times: string }[];
  f2s_experience?: string;
  minimum_order?: string | null;
  farmers_markets?: string | null;
  delivery_details?: string;
  cover_photo?: string;
  carousel_photos?: string[];
  answers?: FormAnswers;
  about_us?: string | null;
  primary_contact_name?: string;
};

export interface FarmFilter {
  status?: FarmStatus;
  counties?: string[];
  cities_served?: string[];
  seasonal_products?: string[];
  meat_products?: string[];
  other_products?: string[];
  approved?: boolean;
  is_archived?: boolean;
}

export type ActiveFarmRejectionDTO = Pick<
  FarmRejectionDTO,
  'id' | 'farm_id' | 'rejection_reason' | 'created_at'
>;

export type AnnouncementDTO = {
  id: string;
  message: string;
  start_date: string;
  end_date?: string;
  created_by: string;
  deleted_at?: string;
  createdAt: string;
  updatedAt: string;
};

export type PublicAnnouncementDTO = Pick<
  AnnouncementDTO,
  'id' | 'message' | 'start_date' | 'end_date'
>;

export type CreateAnnouncementDTO = {
  message: string;
  start_date: string;
  end_date?: string;
};

export type UpdateAnnouncementDTO = {
  message?: string;
  start_date?: string;
  end_date?: string;
};

export type CreateAnnouncementResult = {
  announcement: AnnouncementDTO;
  overlappingAnnouncements: AnnouncementDTO[];
};

export type FarmContactClicksDTO = {
  farmId: string;
  farmName: string;
  clicks: number;
};

export type ContactClickPointDTO = { date: string; clicks: number };

/** Answers to the map's "How are you using the Mississippi Farm Fresh Map?" survey. */
export enum VisitorSurveyAnswer {
  EDUCATOR = 'EDUCATOR',
  FARMER = 'FARMER',
  CHILD_NUTRITION_PROFESSIONAL = 'CHILD_NUTRITION_PROFESSIONAL',
  COMMUNITY_PARTNER = 'COMMUNITY_PARTNER',
  EARLY_CHILDCARE_PROFESSIONAL = 'EARLY_CHILDCARE_PROFESSIONAL',
  OTHER = 'OTHER',
}

export type VisitorSurveyCountDTO = { answer: VisitorSurveyAnswer; responses: number };

export type TrafficCountDTO = { label: string; pageViews: number; visitors: number };

export type TrafficPointDTO = { date: string; pageViews: number; visitors: number };

export type TrafficGranularity = 'hour' | 'day';

export type SiteTrafficDTO = {
  configured: boolean;
  visitors: number;
  pageViews: number;
  previousVisitors: number | null;
  previousPageViews: number | null;
  granularity: TrafficGranularity;
  visitorsOverTime: TrafficPointDTO[];
  topPages: TrafficCountDTO[];
  topRoutes: TrafficCountDTO[];
  topReferrers: TrafficCountDTO[];
  topCountries: TrafficCountDTO[];
  topDevices: TrafficCountDTO[];
  topBrowsers: TrafficCountDTO[];
  topOperatingSystems: TrafficCountDTO[];
};

export type StoredFileDTO = {
  id: string;
  storage_key: string;
  original_file_name: string;
  owner_user_id: string;
  farm_id: string;
  content_type: string | null;
};

export type ImageDimensionsDTO = {
  width: number;
  height: number;
};

export type ImageDTO = {
  id: string;
  farm_id: string;
  storage_key: string;
  content_type: string;
  size: number;
  dimensions: ImageDimensionsDTO;
  index: number;
  /** Small copy used by farm list cards; absent on photos uploaded before thumbnails. */
  thumbnail_key?: string;
};
