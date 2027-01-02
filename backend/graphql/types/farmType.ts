import { gql } from 'apollo-server';

const farmType = gql`
  scalar JSON

  enum FarmStatus {
    PENDING_APPROVAL
    APPROVED
    REJECTED
    DELETED
  }

  type Location {
    lat: Float!
    lng: Float!
  }

  type MarketSalesData {
    market: String!
    times: String!
  }

  type FarmDTO {
    id: ID!
    owner_user_id: ID!
    owner: UserDTO
    usda_farm_id: String
    farm_name: String!
    about_us: String
    primary_contact_name: String
    primary_phone: String!
    primary_email: String!
    website: String
    social_media: JSON
    farm_address: String!
    county: String!
    cities_served: [String!]
    location: Location!
    seasonal_products: [String!]!
    meat_products: [String!]!
    other_products: [String!]!
    seasonal_products_detail: String
    dairy_eggs_detail: String
    meat_products_detail: String
    other_products_detail: String
    growing_practices: [String!]!
    growing_practices_other: String
    food_safety_certifications: [String!]!
    food_safety_other: String
    farm_experiences: [String!]!
    farm_characteristics: [String!]!
    farm_to_school_sales: [String!]!
    location_type: [String!]!
    market_sales_data: [MarketSalesData!]
    f2s_experience: String
    minimum_order: String
    farmers_markets: String
    delivery_details: String
    cover_photo: String
    carousel_photos: [String!]!
    status: FarmStatus!
    is_archived: Boolean!
    "Listed by an admin as a farmers market."
    is_farmers_market: Boolean!
    """
    True once the farm has ever been rejected, even after a later resubmission
    or approval. Distinguishes a first-time application from a resubmitted one.
    """
    was_previously_rejected: Boolean!
    "When the farm was soft-deleted; null unless status is DELETED."
    deleted_at: String
    "Why the farm was deleted, if a reason was given; null unless status is DELETED."
    deletion_reason: String
    """
    Set while the owner's deletion request awaits admin review. The farm keeps
    its status (and its map listing) until the deletion is approved.
    """
    deletion_requested_at: String
    "Set when an admin approves the deletion; the farm is soft-deleted (status DELETED) then."
    deletion_approved_at: String
    "The form version the farm was submitted with; edits keep using it."
    formVersionId: ID!
    formVersion: FormVersionDTO!
    "Answers to the form's non-locked questions, keyed by question id."
    answers: JSON!
    createdAt: String!
    updatedAt: String!
    """
    URL of the farm's first uploaded image, or null when it has none.
    Resolved from stored_files (see fileStorageResolvers) — FarmDTO itself holds
    no image. Lets list views show a photo without an N+1 of filesByFarm calls.
    """
    primary_image_url: String
    "Small copy of primary_image_url for list cards; the full image when it has no small copy."
    primary_thumbnail_url: String
    """
    All of the farm's uploaded images (see imageResolvers). Lets the public map
    load every farm's photos in one request instead of one getImages call per farm.
    """
    images: [Image!]!
  }

  """
  The locked fields are typed; every other question's answer goes in answers,
  keyed by question id, and is checked against formVersionId, which must be the
  latest published form.
  """
  input CreateFarmInput {
    usda_farm_id: String!
    farm_name: String!
    primary_phone: String!
    primary_email: String!
    farm_address: String!
    county: String!
    cities_served: [String!]
    location: LocationInput!
    cover_photo: String
    carousel_photos: [String!]
    formVersionId: ID!
    answers: JSON!
    "Admin only (createFarmForFarmer): no farm number, and most questions are optional."
    is_farmers_market: Boolean
  }

  input LocationInput {
    lat: Float!
    lng: Float!
  }

  input MarketSalesDataInput {
    market: String!
    times: String!
  }

  input FarmFilter {
    status: FarmStatus
    counties: [String!]
    cities_served: [String!]
    seasonal_products: [String!]
    meat_products: [String!]
    other_products: [String!]
    approved: Boolean
    is_archived: Boolean
  }

  input UpdateFarmInput {
    usda_farm_id: String
    farm_name: String
    about_us: String
    primary_contact_name: String
    primary_phone: String
    primary_email: String
    website: String
    social_media: JSON
    farm_address: String
    county: String
    cities_served: [String!]
    location: LocationInput
    seasonal_products: [String!]
    meat_products: [String!]
    other_products: [String!]
    seasonal_products_detail: String
    dairy_eggs_detail: String
    meat_products_detail: String
    other_products_detail: String
    growing_practices: [String!]
    growing_practices_other: String
    food_safety_certifications: [String!]
    food_safety_other: String
    farm_experiences: [String!]
    farm_characteristics: [String!]
    farm_to_school_sales: [String!]
    market_sales_data: [MarketSalesDataInput!]
    f2s_experience: String
    minimum_order: String
    farmers_markets: String
    delivery_details: String
    cover_photo: String
    carousel_photos: [String!]
    "Checked against the farm's own form version, not the latest one."
    answers: JSON
  }

  type Query {
    """
    Approved, non-archived farms for the public map, or any farms for admins.
    Omit pageNumber and pageSize to get every matching farm; pass both to paginate
    (at most 100 per page).
    """
    farms(filter: FarmFilter, pageNumber: Int, pageSize: Int): [FarmDTO!]!
    myFarms: [FarmDTO!]!
    farmsByProximity(lat: Float!, lng: Float!, radiusKm: Float!): [FarmDTO!]!
    farmById(id: ID!): FarmDTO!
    farmsByStatus(status: FarmStatus!): [FarmDTO!]!
    latestActiveFarmRejection(farmId: ID!): ActiveFarmRejectionDTO
    """
    Admin only. The farm's most recent rejection even after the farmer resubmitted
    (which resolves it), so reviewers can see what was asked for last time.
    """
    latestFarmRejection(farmId: ID!): ActiveFarmRejectionDTO
    "Admin only. Farms whose owners have asked for them to be deleted."
    farmDeletionRequests: [FarmDTO!]!
    "The signed-in user's farms whose deletion an admin has approved."
    myApprovedFarmDeletions: [FarmDTO!]!
  }

  type Mutation {
    createFarm(input: CreateFarmInput!): FarmDTO!
    """
    Admin only. Creates a pending farm owned by the farmer with this email, creating
    the farmer's account first (and emailing them a link to set a password) if none
    exists. An existing account's password is never changed. A farmers market
    (input.is_farmers_market) may leave the email out; the admin then owns it.
    """
    createFarmForFarmer(email: String, input: CreateFarmInput!): CreateFarmForFarmerResult!
    updateFarm(id: ID!, input: UpdateFarmInput!): FarmDTO!
    approveFarm(id: ID!): FarmDTO!
    rejectFarm(id: ID!, rejectionReason: String!): ActiveFarmRejectionDTO!
    resubmitFarm(id: ID!, input: UpdateFarmInput!): FarmDTO!
    archiveFarm(id: ID!): FarmDTO!
    unarchiveFarm(id: ID!): FarmDTO!
    deleteFarm(id: ID!, reason: String): FarmDTO!
    restoreFarm(id: ID!): FarmDTO!
    permanentlyDeleteFarm(id: ID!): ID!
    requestFarmDeletion(id: ID!): FarmDTO!
    approveFarmDeletion(id: ID!): FarmDTO!
    denyFarmDeletion(id: ID!): FarmDTO!
  }

  type CreateFarmForFarmerResult {
    farm: FarmDTO!
    "False when the farm was created but the farmer's email could not be sent."
    emailSent: Boolean!
    "True when the farmer still has to set a password before they can sign in."
    needsPasswordSetup: Boolean!
  }

  type ActiveFarmRejectionDTO {
    id: ID!
    farm_id: ID!
    rejection_reason: String!
    created_at: String!
  }
`;

export default farmType;
