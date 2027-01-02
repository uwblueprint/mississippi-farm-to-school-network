import { ForbiddenError, UserInputError } from 'apollo-server';
import IFarmService from '@/services/interfaces/farmService';
import {
  CreateFarmInput,
  FarmDTO,
  FarmFilter,
  FarmStatus,
  UpdateFarmInput,
  LocationDTO,
  FarmRejectionDTO,
  ActiveFarmRejectionDTO,
  FarmRejectionResolutionType,
  FarmSnapshotDTO,
  EmailChangeEntry,
  FormAnswers,
  FormVersionDTO,
} from '@/types';
import {
  GROWING_PRACTICES,
  SEASONAL_PRODUCTS,
  MEAT_PRODUCTS,
  OTHER_PRODUCTS,
  FOOD_SAFETY_CERTIFICATIONS,
  FARM_EXPERIENCES,
  FARM_CHARACTERISTICS,
  FARM_TO_SCHOOL_SALES,
  assertAllowedValues,
} from '@/constants/farmOptions';
import { INITIAL_FORM_VERSION_ID } from '@/constants/defaultForm';
import FormService from '@/services/implementations/formService';
import IFormService from '@/services/interfaces/formService';
import UserService from '@/services/implementations/userService';
import EmailService from '@/services/implementations/emailService';
import IUserService from '@/services/interfaces/userService';
import IEmailService from '@/services/interfaces/emailService';
import nodemailerConfig from '@/nodemailer.config';
import { getErrorMessage } from '@/utilities/errorUtils';
import {
  changesRequestedEmail,
  farmApprovedEmail,
  farmRemovedEmail,
  findFarmOwner,
  findOwnerName,
  newFarmEmail,
  resubmissionEmail,
} from '@/utilities/farmEmails';
import logger from '@/utilities/logger';
import { farmersMarketSections } from '@/utilities/farmersMarketForm';
import type { Query } from 'firebase-admin/firestore';
import {
  Collections,
  FirestoreLocation,
  arraysOverlap,
  getFirestore,
  haversineKm,
  newId,
  toIso,
} from '@/utilities/firestore';
import {
  LEGACY_QUESTION_IDS,
  LegacyFarmFields,
  allQuestions,
  answersFromLegacyFields,
  checkLockedFields,
  legacyFarmFields,
  validateAnswers,
} from '@/utilities/formAnswers';

const Logger = logger(__filename);
const userService: IUserService = new UserService();
const formService: IFormService = new FormService();
const emailService: IEmailService = new EmailService(nodemailerConfig);
const ADMIN_RESUBMISSION_EMAIL = 'mfsn@uwblueprint.org';
const EXCLUDED_RESUBMISSION_DIFF_FIELDS = new Set([
  'id',
  'owner_user_id',
  'createdAt',
  'updatedAt',
  'status',
  'cover_photo',
  'carousel_photos',
]);
const FORM_SOCIAL_MEDIA_KEYS = ['instagram', 'facebook', 'other'];
const STALE_FARM_FORM_MESSAGE =
  'The farm form has been updated since you opened it. Reload the page to see the latest questions.';

type FarmFieldDiff = {
  field: string;
  previous: unknown;
  current: unknown;
};

type FarmDoc = {
  owner_user_id: string;
  usda_farm_id: string;
  farm_name: string;
  about_us?: string | null;
  primary_contact_name?: string | null;
  primary_phone: string;
  primary_email: string;
  website: string | null;
  social_media: Record<string, unknown> | null;
  farm_address: string;
  county: string;
  cities_served: string[];
  location: FirestoreLocation;
  seasonal_products: string[];
  meat_products: string[];
  other_products: string[];
  seasonal_products_detail: string | null;
  dairy_eggs_detail?: string | null;
  meat_products_detail: string | null;
  other_products_detail: string | null;
  market_sales_data: { market: string; times: string }[] | null;
  growing_practices: string[];
  growing_practices_other?: string | null;
  food_safety_certifications: string[];
  food_safety_other?: string | null;
  farm_experiences: string[];
  farm_characteristics: string[];
  farm_to_school_sales: string[];
  location_type?: string[];
  f2s_experience: string | null;
  minimum_order: string | number | null;
  farmers_markets?: string | null;
  delivery_details: string | null;
  cover_photo: string | null;
  carousel_photos: string[];
  status: FarmStatus;
  is_archived: boolean;
  is_farmers_market?: boolean;
  rejection_reason?: string | null;
  rejection_snapshot?: Partial<FarmDTO> | null;
  // Optional because farms created before soft delete existed don't have them.
  deleted_at?: string | null;
  deletion_reason?: string | null;
  status_before_deletion?: FarmStatus | null;
  deletion_requested_at?: string | null;
  deletion_approved_at?: string | null;
  formVersionId?: string;
  answers?: FormAnswers;
  createdAt: string;
  updatedAt: string;
};

type AnswerUpdate = {
  answers: FormAnswers;
  fields: LegacyFarmFields;
  // Question labels by id, so the resubmission email can name changed answers.
  labels: Record<string, string>;
};

type FarmRejectionDoc = {
  farm_id: string;
  rejected_by_user_id: string;
  rejection_reason: string;
  farm_snapshot: FarmSnapshotDTO;
  farm_snapshot_updated_at: string;
  created_at: string;
  resolved_at: string | null;
  resolution_type: FarmRejectionResolutionType | null;
};

const MAX_FARMS_PAGE_SIZE = 100;

class FarmService implements IFarmService {
  private farms() {
    return getFirestore().collection(Collections.farms);
  }

  private farmUsdaIds() {
    return getFirestore().collection(Collections.farmUsdaIds);
  }

  private rejections() {
    return getFirestore().collection(Collections.farmRejections);
  }

  private validateFarmOptionArrays(input: UpdateFarmInput): void {
    if (input.seasonal_products !== undefined) {
      assertAllowedValues(input.seasonal_products, SEASONAL_PRODUCTS, 'seasonal_products');
    }
    if (input.meat_products !== undefined) {
      assertAllowedValues(input.meat_products, MEAT_PRODUCTS, 'meat_products');
    }
    if (input.other_products !== undefined) {
      assertAllowedValues(input.other_products, OTHER_PRODUCTS, 'other_products');
    }
    if (input.growing_practices !== undefined) {
      assertAllowedValues(input.growing_practices, GROWING_PRACTICES, 'growing_practices');
    }
    if (input.food_safety_certifications !== undefined) {
      assertAllowedValues(
        input.food_safety_certifications,
        FOOD_SAFETY_CERTIFICATIONS,
        'food_safety_certifications'
      );
    }
    if (input.farm_experiences !== undefined) {
      assertAllowedValues(input.farm_experiences, FARM_EXPERIENCES, 'farm_experiences');
    }
    if (input.farm_characteristics !== undefined) {
      assertAllowedValues(input.farm_characteristics, FARM_CHARACTERISTICS, 'farm_characteristics');
    }
    if (input.farm_to_school_sales !== undefined) {
      assertAllowedValues(input.farm_to_school_sales, FARM_TO_SCHOOL_SALES, 'farm_to_school_sales');
    }
  }

  private async getFarmDoc(id: string): Promise<{ id: string; data: FarmDoc }> {
    const doc = await this.farms().doc(id).get();
    if (!doc.exists) {
      throw new Error(`Farm with id ${id} not found.`);
    }
    return { id: doc.id, data: doc.data() as FarmDoc };
  }

  /**
   * Reads, checks and writes a farm in one transaction, so a concurrent write
   * (e.g. an approve racing a delete) makes this retry against the fresh doc
   * instead of overwriting it with a stale copy. `build` may run more than once,
   * so it must not have side effects; it returns the next doc, or null to leave
   * the farm unchanged. Resolves to the farm as it stands after the transaction.
   */
  private async writeFarmInTransaction(
    farmId: string,
    build: (data: FarmDoc) => FarmDoc | null
  ): Promise<FarmDoc> {
    const farmRef = this.farms().doc(farmId);
    return getFirestore().runTransaction(async (tx) => {
      const snap = await tx.get(farmRef);
      if (!snap.exists) {
        throw new Error(`Farm with id ${farmId} not found.`);
      }
      const data = snap.data() as FarmDoc;
      const next = build(data);
      if (!next) return data;
      tx.set(farmRef, next);
      return next;
    });
  }

  /**
   * Checks an update's answers against the farm's own form version, which never
   * changes, so it's safe to read outside the update's transaction.
   */
  private async getAnswerUpdate(farmId: string, answers: unknown): Promise<AnswerUpdate> {
    const { data } = await this.getFarmDoc(farmId);
    const form = await formService.getFormVersion(data.formVersionId ?? INITIAL_FORM_VERSION_ID);
    const cleaned = validateAnswers(
      data.is_farmers_market ? farmersMarketSections(form.sections) : form.sections,
      answers
    );
    return {
      answers: cleaned,
      fields: legacyFarmFields(form.sections, cleaned),
      labels: Object.fromEntries(allQuestions(form.sections).map((q) => [q.id, q.label])),
    };
  }

  /**
   * Checks a new farm against the published form: it must be on the latest form
   * version, and its answers must be valid for it. Returns that form and the
   * cleaned answers. Writes nothing.
   */
  private async checkNewFarmAnswers(
    input: CreateFarmInput
  ): Promise<{ form: FormVersionDTO; answers: FormAnswers }> {
    const form = await formService.getPublishedForm();
    if (input.formVersionId !== form.id) {
      throw new UserInputError(STALE_FARM_FORM_MESSAGE);
    }
    const sections = input.is_farmers_market ? farmersMarketSections(form.sections) : form.sections;
    checkLockedFields(sections, input);
    return { form, answers: validateAnswers(sections, input.answers) };
  }

  async assertCanCreateFarm(input: CreateFarmInput): Promise<void> {
    await this.checkNewFarmAnswers(input);

    const usdaId = input.usda_farm_id.trim();
    if (usdaId && (await this.farmUsdaIds().doc(usdaId).get()).exists) {
      throw new Error('Farm with that USDA farm ID already exists.');
    }
  }

  private buildUpdateValues(
    farm: FarmDoc,
    input: UpdateFarmInput,
    answerUpdate: AnswerUpdate | null
  ): Partial<FarmDoc> {
    const values = Object.fromEntries(
      Object.entries(input).filter(([key, value]) => key !== 'answers' && value !== undefined)
    ) as Partial<FarmDoc>;
    if (!answerUpdate) return values;

    const { social_media: formSocial, ...fields } = answerUpdate.fields;
    const kept = Object.fromEntries(
      Object.entries(farm.social_media ?? {}).filter(
        ([key]) => !FORM_SOCIAL_MEDIA_KEYS.includes(key)
      )
    );
    const social_media = { ...kept, ...formSocial };
    return {
      ...values,
      ...fields,
      social_media: Object.keys(social_media).length > 0 ? social_media : null,
      answers: answerUpdate.answers,
    };
  }

  async createFarm(ownerUserId: string, input: CreateFarmInput): Promise<FarmDTO> {
    let createdFarm: FarmDTO;

    try {
      const { form, answers } = await this.checkNewFarmAnswers(input);
      const { social_media, ...fields } = legacyFarmFields(form.sections, answers);

      const id = newId();
      const now = new Date().toISOString();
      const usdaId = input.usda_farm_id.trim();
      const data: FarmDoc = {
        owner_user_id: ownerUserId,
        usda_farm_id: usdaId,
        farm_name: input.farm_name,
        primary_phone: input.primary_phone,
        primary_email: input.primary_email,
        social_media: Object.keys(social_media).length > 0 ? social_media : null,
        farm_address: input.farm_address,
        county: input.county,
        cities_served: input.cities_served ?? [],
        location: { lat: input.location.lat, lng: input.location.lng },
        ...fields,
        market_sales_data: null,
        cover_photo: input.cover_photo ?? null,
        carousel_photos: input.carousel_photos ?? [],
        status: FarmStatus.PENDING_APPROVAL,
        is_archived: false,
        is_farmers_market: input.is_farmers_market ?? false,
        formVersionId: form.id,
        answers,
        createdAt: now,
        updatedAt: now,
      };

      // Blank when the form doesn't ask for a farm number, so there's nothing to keep unique.
      const usdaIdRef = usdaId ? this.farmUsdaIds().doc(usdaId) : null;
      try {
        await getFirestore().runTransaction(async (tx) => {
          if (usdaIdRef && (await tx.get(usdaIdRef)).exists) {
            throw new Error('Farm with that USDA farm ID already exists.');
          }
          // Re-checked here so a form published after the check above can't be skipped.
          if ((await formService.getPublishedForm(tx)).id !== form.id) {
            throw new UserInputError(STALE_FARM_FORM_MESSAGE);
          }
          if (usdaIdRef) tx.create(usdaIdRef, { farm_id: id });
          tx.set(this.farms().doc(id), data);
        });
      } catch (error: unknown) {
        if ((error as { code?: number }).code === 6 /* ALREADY_EXISTS */) {
          throw new Error('Farm with that USDA farm ID already exists.');
        }
        throw error;
      }

      createdFarm = this.convertToFarmDTO(id, data);
    } catch (error: unknown) {
      Logger.error(`Failed to create farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }

    try {
      const ownerName = await findOwnerName(userService, ownerUserId);
      const { subject, template } = newFarmEmail(createdFarm.farm_name, ownerName);
      await emailService.sendEmail(process.env.MAILER_USER!, subject, template);
    } catch (error: unknown) {
      Logger.warn(
        `Farm created but failed to send admin notification email. Reason = ${getErrorMessage(error)}`
      );
    }

    return createdFarm;
  }

  async getFarmsByProximity(lat: number, lng: number, radiusKm: number): Promise<FarmDTO[]> {
    try {
      // Firestore has no native radius query, so we still scan every approved, non-archived
      // farm and filter in memory; a geohash-bucketed index would be needed to bound this.
      const snap = await this.farms()
        .where('status', '==', FarmStatus.APPROVED)
        .where('is_archived', '==', false)
        .get();

      return snap.docs
        .map((doc) => ({ id: doc.id, data: doc.data() as FarmDoc }))
        .map(({ id, data }) => ({
          dto: this.convertToFarmDTO(id, data),
          distance: haversineKm(lat, lng, data.location.lat, data.location.lng),
        }))
        .filter(({ distance }) => distance <= radiusKm)
        .sort((a, b) => a.distance - b.distance)
        .map(({ dto }) => dto);
    } catch (error: unknown) {
      Logger.error(`Failed to get farms by proximity. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getFarms(
    pageNumber?: number,
    pageSize?: number,
    filter?: FarmFilter
  ): Promise<Array<FarmDTO>> {
    try {
      if (pageNumber != null && pageSize != null) {
        if (!Number.isInteger(pageNumber) || pageNumber < 1) {
          throw new Error('pageNumber must be an integer >= 1');
        }
        if (!Number.isInteger(pageSize) || pageSize < 1) {
          throw new Error('pageSize must be an integer >= 1');
        }
        if (pageSize > MAX_FARMS_PAGE_SIZE) {
          throw new Error(`pageSize must not exceed ${MAX_FARMS_PAGE_SIZE}`);
        }
      }

      // Push simple equality filters down to Firestore so the hottest path (the public,
      // non-admin farms query, which always sets status + is_archived) doesn't have to
      // read the whole collection to throw most of it away.
      let query: Query = this.farms();
      if (filter?.status) {
        query = query.where('status', '==', filter.status);
      }
      if (filter?.is_archived !== undefined) {
        query = query.where('is_archived', '==', filter.is_archived);
      }

      const snap = await query.get();
      let farms = snap.docs.map((doc) => this.convertToFarmDTO(doc.id, doc.data() as FarmDoc));

      if (!filter?.status && filter?.approved !== undefined) {
        farms = farms.filter((f) =>
          filter.approved ? f.status === FarmStatus.APPROVED : f.status !== FarmStatus.APPROVED
        );
      }

      if (filter?.counties?.length) {
        const counties = new Set(filter.counties);
        farms = farms.filter((f) => counties.has(f.county));
      }

      if (filter?.cities_served?.length) {
        farms = farms.filter((f) => arraysOverlap(f.cities_served, filter.cities_served));
      }

      if (filter?.seasonal_products?.length) {
        farms = farms.filter((f) => arraysOverlap(f.seasonal_products, filter.seasonal_products));
      }

      if (filter?.meat_products?.length) {
        farms = farms.filter((f) => arraysOverlap(f.meat_products, filter.meat_products));
      }

      if (filter?.other_products?.length) {
        farms = farms.filter((f) => arraysOverlap(f.other_products, filter.other_products));
      }

      farms.sort((a, b) => {
        const countyCmp = a.county.localeCompare(b.county);
        if (countyCmp !== 0) return countyCmp;
        return a.farm_name.localeCompare(b.farm_name);
      });

      if (pageNumber != null && pageSize != null) {
        const offset = (pageNumber - 1) * pageSize;
        farms = farms.slice(offset, offset + pageSize);
      }

      return farms;
    } catch (error: unknown) {
      Logger.error(`Failed to get farms. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async updateFarm(id: string, input: UpdateFarmInput, isAdmin: boolean): Promise<FarmDTO> {
    try {
      this.validateFarmOptionArrays(input);
      const answerUpdate =
        input.answers !== undefined ? await this.getAnswerUpdate(id, input.answers) : null;

      const farmRef = this.farms().doc(id);
      // The permission checks, usda_farm_id move, farm write and rejection
      // resolution all run in one transaction, so an edit can't overwrite a
      // concurrent delete/archive (or vice versa) with a stale copy of the farm.
      const { farm, next, resubmissionDiff } = await getFirestore().runTransaction(async (tx) => {
        const farmSnap = await tx.get(farmRef);
        if (!farmSnap.exists) {
          throw new Error(`Farm with id ${id} not found.`);
        }
        const farm = farmSnap.data() as FarmDoc;

        if (farm.is_archived && !isAdmin) {
          throw new ForbiddenError(
            'This farm is archived and cannot be edited. Please contact an administrator.'
          );
        }

        if (farm.status === FarmStatus.DELETED && !isAdmin) {
          throw new ForbiddenError(
            'This farm has been deleted and cannot be edited. Please contact an administrator.'
          );
        }

        const now = new Date().toISOString();
        const updateValues = this.buildUpdateValues(farm, input, answerUpdate);
        const next: FarmDoc = {
          ...farm,
          ...updateValues,
          location: updateValues.location
            ? { lat: updateValues.location.lat, lng: updateValues.location.lng }
            : farm.location,
          updatedAt: now,
        } as FarmDoc;

        // Editing a REJECTED farm through this path (rather than resubmitFarm)
        // sends it back for review when anything changed, which also resolves its
        // open rejection record(s), or getLatestActiveRejection keeps showing a
        // rejection banner forever.
        let resubmissionDiff: FarmFieldDiff[] = [];
        if (farm.status === FarmStatus.REJECTED) {
          const farmBeforeUpdate = this.convertToFarmDTO(id, farm);
          resubmissionDiff = this.generateFieldLevelDiffAgainstPersisted(
            this.getRejectedSnapshot(farm, farmBeforeUpdate),
            this.convertToFarmDTO(id, next),
            updateValues,
            answerUpdate?.labels ?? {}
          );
          if (resubmissionDiff.length > 0) next.status = FarmStatus.PENDING_APPROVAL;
        }

        // Firestore transactions need every read before the first write.
        const movesUsdaId = (next.usda_farm_id || '') !== (farm.usda_farm_id || '');
        const newUsdaRef =
          movesUsdaId && next.usda_farm_id ? this.farmUsdaIds().doc(next.usda_farm_id) : null;
        if (newUsdaRef && (await tx.get(newUsdaRef)).exists) {
          throw new Error('Farm with that USDA farm ID already exists.');
        }
        const openRejectionsSnap =
          resubmissionDiff.length > 0
            ? await tx.get(this.rejections().where('farm_id', '==', id))
            : null;

        if (newUsdaRef) {
          tx.create(newUsdaRef, { farm_id: id });
        }
        if (movesUsdaId && farm.usda_farm_id) {
          tx.delete(this.farmUsdaIds().doc(farm.usda_farm_id));
        }
        tx.set(farmRef, next);
        for (const doc of openRejectionsSnap?.docs ?? []) {
          const data = doc.data() as FarmRejectionDoc;
          if (data.resolved_at == null) {
            tx.update(doc.ref, {
              resolved_at: now,
              resolution_type: FarmRejectionResolutionType.RESUBMITTED,
            });
          }
        }

        return { farm, next, resubmissionDiff };
      });

      const updatedFarm = this.convertToFarmDTO(id, next);
      if (resubmissionDiff.length > 0) {
        await this.notifyAdminsAboutResubmission(
          updatedFarm,
          this.getRejectionReason(farm),
          this.buildDiffEntries(resubmissionDiff)
        );
      }
      return updatedFarm;
    } catch (error: unknown) {
      Logger.error(`Failed to update farm. Reason = ${getErrorMessage(error)}`);
      if ((error as { code?: number }).code === 6 /* ALREADY_EXISTS */) {
        throw new Error('Farm with that USDA farm ID already exists.');
      }
      throw error;
    }
  }

  async approveFarm(farmId: string): Promise<FarmDTO> {
    let updatedFarm: FarmDTO;

    try {
      let alreadyApproved = false;
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (data.status === FarmStatus.APPROVED) {
          alreadyApproved = true;
          return null;
        }
        if (data.status === FarmStatus.DELETED) {
          throw new Error('Cannot approve a deleted farm. Restore it instead.');
        }
        return { ...data, status: FarmStatus.APPROVED, updatedAt: new Date().toISOString() };
      });

      if (alreadyApproved) {
        Logger.warn(`Farm with id ${farmId} is already approved.`);
        return this.convertToFarmDTO(farmId, farm);
      }
      updatedFarm = this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to approve farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }

    try {
      const owner = await findFarmOwner(userService, updatedFarm.owner_user_id);
      const { subject, template } = farmApprovedEmail(updatedFarm.farm_name, owner.firstName);
      await emailService.sendEmail(owner.email, subject, template);
    } catch (error: unknown) {
      Logger.warn(
        `Farm approved but failed to send approval email. Reason = ${getErrorMessage(error)}`
      );
    }

    return updatedFarm;
  }

  async createFarmRejection(
    farmId: string,
    rejectedByUserId: string,
    rejectionReason: string
  ): Promise<FarmRejectionDTO> {
    let rejection: FarmRejectionDTO;
    let farmDto: FarmDTO;

    try {
      const farmRef = this.farms().doc(farmId);
      const id = newId();
      const now = new Date().toISOString();

      // Runs the read-check-write as one transaction so a concurrent approveFarm
      // can't race this: whichever commits first wins, and the other retries and
      // sees the up-to-date status, instead of silently overwriting each other.
      const { rejectionRecord, farm } = await getFirestore().runTransaction(async (tx) => {
        const farmSnap = await tx.get(farmRef);
        if (!farmSnap.exists) {
          throw new Error(`Farm with id ${farmId} not found.`);
        }
        const farmData = farmSnap.data() as FarmDoc;

        if (farmData.status === FarmStatus.APPROVED) {
          throw new Error('Cannot reject a farm that has already been approved.');
        }
        if (farmData.status === FarmStatus.DELETED) {
          throw new Error('Cannot reject a deleted farm.');
        }

        const farmSnapshot = this.convertToFarmSnapshot(farmId, farmData);
        const record: FarmRejectionDoc = {
          farm_id: farmId,
          rejected_by_user_id: rejectedByUserId,
          rejection_reason: rejectionReason,
          farm_snapshot: farmSnapshot,
          farm_snapshot_updated_at: farmData.updatedAt,
          created_at: now,
          resolved_at: null,
          resolution_type: null,
        };

        tx.create(this.rejections().doc(id), record);
        tx.set(farmRef, {
          ...farmData,
          status: FarmStatus.REJECTED,
          rejection_reason: rejectionReason,
          rejection_snapshot: this.convertToFarmDTO(farmId, farmData),
          updatedAt: now,
        } satisfies FarmDoc);

        return { rejectionRecord: record, farm: farmData };
      });

      rejection = this.convertToFarmRejectionDTO(id, rejectionRecord);
      farmDto = this.convertToFarmDTO(farmId, {
        ...farm,
        status: FarmStatus.REJECTED,
        rejection_reason: rejectionReason,
        updatedAt: now,
      });
    } catch (error: unknown) {
      Logger.error(`Failed to create farm rejection. Reason = ${getErrorMessage(error)}`);
      throw error;
    }

    try {
      const owner = await findFarmOwner(userService, farmDto.owner_user_id);
      const { subject, template } = changesRequestedEmail(
        farmDto.farm_name,
        owner.firstName,
        rejectionReason
      );
      await emailService.sendEmail(owner.email, subject, template);
    } catch (error: unknown) {
      Logger.warn(
        `Farm rejected but failed to send rejection email. Reason = ${getErrorMessage(error)}`
      );
    }

    return rejection;
  }

  async getLatestFarmRejectionByFarmId(farmId: string): Promise<FarmRejectionDTO | null> {
    try {
      const snap = await this.rejections().where('farm_id', '==', farmId).get();
      if (snap.empty) return null;

      const sorted = snap.docs
        .map((doc) => ({ id: doc.id, data: doc.data() as FarmRejectionDoc }))
        .sort((a, b) => b.data.created_at.localeCompare(a.data.created_at));

      return this.convertToFarmRejectionDTO(sorted[0].id, sorted[0].data);
    } catch (error: unknown) {
      Logger.error(`Failed to get latest farm rejection. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  private convertToFarmSnapshot(id: string, data: FarmDoc): FarmSnapshotDTO {
    if (!data.location) {
      Logger.error(`Farm ${id} has invalid or missing location`);
      throw new Error(`Farm ${id} is missing a valid location`);
    }

    return {
      id,
      owner_user_id: data.owner_user_id,
      usda_farm_id: data.usda_farm_id,
      farm_name: data.farm_name,
      about_us: data.about_us ?? null,
      primary_contact_name: data.primary_contact_name ?? null,
      primary_phone: data.primary_phone,
      primary_email: data.primary_email,
      website: data.website ?? null,
      social_media: data.social_media ?? null,
      farm_address: data.farm_address,
      county: data.county,
      cities_served: data.cities_served ?? [],
      location: {
        type: 'Point',
        coordinates: [data.location.lng, data.location.lat],
      },
      seasonal_products: data.seasonal_products as FarmSnapshotDTO['seasonal_products'],
      meat_products: data.meat_products as FarmSnapshotDTO['meat_products'],
      other_products: data.other_products as FarmSnapshotDTO['other_products'],
      seasonal_products_detail: data.seasonal_products_detail ?? null,
      dairy_eggs_detail: data.dairy_eggs_detail ?? null,
      meat_products_detail: data.meat_products_detail ?? null,
      other_products_detail: data.other_products_detail ?? null,
      market_sales_data: data.market_sales_data ?? null,
      growing_practices: data.growing_practices as FarmSnapshotDTO['growing_practices'],
      growing_practices_other: data.growing_practices_other ?? null,
      food_safety_certifications:
        data.food_safety_certifications as FarmSnapshotDTO['food_safety_certifications'],
      food_safety_other: data.food_safety_other ?? null,
      farm_experiences: data.farm_experiences as FarmSnapshotDTO['farm_experiences'],
      farm_characteristics: data.farm_characteristics as FarmSnapshotDTO['farm_characteristics'],
      farm_to_school_sales: data.farm_to_school_sales as FarmSnapshotDTO['farm_to_school_sales'],
      location_type: (data.location_type ?? []) as FarmSnapshotDTO['location_type'],
      f2s_experience: data.f2s_experience ?? null,
      minimum_order:
        data.minimum_order == null || data.minimum_order === '' ? null : String(data.minimum_order),
      farmers_markets: data.farmers_markets ?? null,
      delivery_details: data.delivery_details ?? null,
      cover_photo: data.cover_photo ?? null,
      carousel_photos: data.carousel_photos ?? [],
      status: data.status,
      is_archived: data.is_archived,
      is_farmers_market: data.is_farmers_market ?? false,
      was_previously_rejected: Boolean(data.rejection_reason),
      deleted_at: data.deleted_at ? toIso(data.deleted_at) : null,
      deletion_reason: data.deletion_reason ?? null,
      deletion_requested_at: data.deletion_requested_at ? toIso(data.deletion_requested_at) : null,
      deletion_approved_at: data.deletion_approved_at ? toIso(data.deletion_approved_at) : null,
      formVersionId: data.formVersionId ?? INITIAL_FORM_VERSION_ID,
      answers: data.answers ?? answersFromLegacyFields(data),
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  }

  private convertToFarmRejectionDTO(id: string, data: FarmRejectionDoc): FarmRejectionDTO {
    return {
      id,
      farm_id: data.farm_id,
      rejected_by_user_id: data.rejected_by_user_id,
      rejection_reason: data.rejection_reason,
      farm_snapshot: data.farm_snapshot,
      farm_snapshot_updated_at: toIso(data.farm_snapshot_updated_at),
      created_at: toIso(data.created_at),
      resolved_at: data.resolved_at == null ? null : toIso(data.resolved_at),
      resolution_type: data.resolution_type,
    };
  }

  private convertToFarmDTO(id: string, data: FarmDoc): FarmDTO {
    if (!data.location) {
      Logger.error(`Farm ${id} has invalid or missing location`);
      throw new Error(`Farm with id ${id} is missing a valid location.`);
    }

    const location: LocationDTO = { lat: data.location.lat, lng: data.location.lng };

    return {
      id,
      owner_user_id: data.owner_user_id,
      usda_farm_id: data.usda_farm_id,
      farm_name: data.farm_name,
      about_us: data.about_us ?? null,
      primary_contact_name: data.primary_contact_name ?? null,
      primary_phone: data.primary_phone,
      primary_email: data.primary_email,
      website: data.website ?? null,
      social_media: data.social_media ?? null,
      farm_address: data.farm_address,
      county: data.county,
      cities_served: data.cities_served ?? [],
      location,
      seasonal_products: data.seasonal_products as FarmDTO['seasonal_products'],
      meat_products: data.meat_products as FarmDTO['meat_products'],
      other_products: data.other_products as FarmDTO['other_products'],
      seasonal_products_detail: data.seasonal_products_detail ?? null,
      dairy_eggs_detail: data.dairy_eggs_detail ?? null,
      meat_products_detail: data.meat_products_detail ?? null,
      other_products_detail: data.other_products_detail ?? null,
      market_sales_data: data.market_sales_data ?? null,
      growing_practices: data.growing_practices as FarmDTO['growing_practices'],
      growing_practices_other: data.growing_practices_other ?? null,
      food_safety_certifications:
        data.food_safety_certifications as FarmDTO['food_safety_certifications'],
      food_safety_other: data.food_safety_other ?? null,
      farm_experiences: data.farm_experiences as FarmDTO['farm_experiences'],
      farm_characteristics: data.farm_characteristics as FarmDTO['farm_characteristics'],
      farm_to_school_sales: data.farm_to_school_sales as FarmDTO['farm_to_school_sales'],
      location_type: (data.location_type ?? []) as FarmDTO['location_type'],
      f2s_experience: data.f2s_experience ?? null,
      minimum_order:
        data.minimum_order == null || data.minimum_order === '' ? null : String(data.minimum_order),
      farmers_markets: data.farmers_markets ?? null,
      delivery_details: data.delivery_details ?? null,
      cover_photo: data.cover_photo ?? null,
      carousel_photos: data.carousel_photos ?? [],
      status: data.status,
      is_archived: data.is_archived,
      is_farmers_market: data.is_farmers_market ?? false,
      was_previously_rejected: Boolean(data.rejection_reason),
      deleted_at: data.deleted_at ? toIso(data.deleted_at) : null,
      deletion_reason: data.deletion_reason ?? null,
      deletion_requested_at: data.deletion_requested_at ? toIso(data.deletion_requested_at) : null,
      deletion_approved_at: data.deletion_approved_at ? toIso(data.deletion_approved_at) : null,
      formVersionId: data.formVersionId ?? INITIAL_FORM_VERSION_ID,
      answers: data.answers ?? answersFromLegacyFields(data),
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  }

  async getFarmsByStatus(status: FarmStatus): Promise<FarmDTO[]> {
    try {
      const snap = await this.farms()
        .where('status', '==', status)
        .where('is_archived', '==', false)
        .get();
      return snap.docs.map((doc) => this.convertToFarmDTO(doc.id, doc.data() as FarmDoc));
    } catch (error: unknown) {
      Logger.error(`Failed to get farms by status. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getFarmsByOwner(
    ownerUserId: string,
    { includeDeleted = false }: { includeDeleted?: boolean } = {}
  ): Promise<FarmDTO[]> {
    try {
      const snap = await this.farms().where('owner_user_id', '==', ownerUserId).get();
      return snap.docs
        .map((doc) => this.convertToFarmDTO(doc.id, doc.data() as FarmDoc))
        .filter((farm) => includeDeleted || farm.status !== FarmStatus.DELETED);
    } catch (error: unknown) {
      Logger.error(`Failed to get farms by owner. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getFarmById(farmId: string): Promise<FarmDTO> {
    try {
      const { id, data } = await this.getFarmDoc(farmId);
      return this.convertToFarmDTO(id, data);
    } catch (error: unknown) {
      Logger.error(`Failed to get farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async archiveFarm(farmId: string): Promise<FarmDTO> {
    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (data.is_archived) {
          Logger.warn(`Farm with id ${farmId} is already archived.`);
          return null;
        }
        return { ...data, is_archived: true, updatedAt: new Date().toISOString() };
      });
      return this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to archive farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async unarchiveFarm(farmId: string): Promise<FarmDTO> {
    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (!data.is_archived) {
          Logger.warn(`Farm with id ${farmId} is not archived.`);
          return null;
        }
        return {
          ...data,
          is_archived: false,
          deletion_requested_at: null,
          deletion_approved_at: null,
          updatedAt: new Date().toISOString(),
        };
      });
      return this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to unarchive farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  /** Fields that soft-delete a farm; shared by deleteFarm and approveFarmDeletion. */
  private softDeleteFields(data: FarmDoc, now: string, reason: string | null) {
    return {
      status: FarmStatus.DELETED,
      status_before_deletion: data.status,
      deleted_at: now,
      deletion_reason: reason,
      deletion_requested_at: null,
    };
  }

  async deleteFarm(farmId: string, reason?: string | null): Promise<FarmDTO> {
    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (data.status === FarmStatus.DELETED) {
          Logger.warn(`Farm with id ${farmId} is already deleted.`);
          return null;
        }
        const now = new Date().toISOString();
        return {
          ...data,
          ...this.softDeleteFields(data, now, reason?.trim() || null),
          updatedAt: now,
        };
      });
      return this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to delete farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async restoreFarm(farmId: string): Promise<FarmDTO> {
    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (data.status !== FarmStatus.DELETED) {
          Logger.warn(`Farm with id ${farmId} is not deleted.`);
          return null;
        }
        return {
          ...data,
          status: data.status_before_deletion ?? FarmStatus.APPROVED,
          status_before_deletion: null,
          is_archived: false,
          deleted_at: null,
          deletion_reason: null,
          deletion_approved_at: null,
          updatedAt: new Date().toISOString(),
        };
      });
      return this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to restore farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async permanentlyDeleteFarm(farmId: string): Promise<string[]> {
    try {
      const db = getFirestore();
      const farmRef = this.farms().doc(farmId);
      // The status check and the deletes share one transaction, so a concurrent
      // restore can't slip in between and leave an active farm to be wiped.
      const storageKeys = await db.runTransaction(async (tx) => {
        const farmSnap = await tx.get(farmRef);
        if (!farmSnap.exists) {
          throw new Error(`Farm with id ${farmId} not found.`);
        }
        const data = farmSnap.data() as FarmDoc;
        if (data.status !== FarmStatus.DELETED && !data.is_archived) {
          throw new Error('Only deleted or archived farms can be permanently deleted.');
        }

        const [rejectionsSnap, imagesSnap, filesSnap] = await Promise.all([
          tx.get(this.rejections().where('farm_id', '==', farmId)),
          tx.get(db.collection(Collections.images).where('farm_id', '==', farmId)),
          tx.get(db.collection(Collections.storedFiles).where('farm_id', '==', farmId)),
        ]);

        tx.delete(farmRef);
        if (data.usda_farm_id) {
          tx.delete(this.farmUsdaIds().doc(data.usda_farm_id));
        }
        for (const doc of [...rejectionsSnap.docs, ...imagesSnap.docs, ...filesSnap.docs]) {
          tx.delete(doc.ref);
        }

        // Images can also have a small copy stored under thumbnail_key.
        return [...imagesSnap.docs, ...filesSnap.docs]
          .flatMap((doc) => {
            const { storage_key, thumbnail_key } = doc.data() as {
              storage_key?: string;
              thumbnail_key?: string;
            };
            return [storage_key, thumbnail_key];
          })
          .filter((key): key is string => Boolean(key));
      });
      return [...new Set(storageKeys)];
    } catch (error: unknown) {
      Logger.error(`Failed to permanently delete farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async requestFarmDeletion(farmId: string): Promise<FarmDTO> {
    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (data.is_archived || data.status === FarmStatus.DELETED) {
          throw new Error(`Farm with id ${farmId} has already been deleted.`);
        }
        if (data.deletion_requested_at) return null;
        const now = new Date().toISOString();
        return { ...data, deletion_requested_at: now, updatedAt: now };
      });
      return this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to request farm deletion. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async approveFarmDeletion(farmId: string): Promise<FarmDTO> {
    let deletedFarm: FarmDTO;

    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (!data.deletion_requested_at) {
          throw new Error(`Farm with id ${farmId} has no pending deletion request.`);
        }
        // Soft-delete (not archive) so the farm lands in Archived & Changes Requested, where
        // an admin can still restore or permanently delete it.
        const now = new Date().toISOString();
        return {
          ...data,
          ...this.softDeleteFields(data, now, 'Requested by farm owner'),
          deletion_approved_at: now,
          updatedAt: now,
        };
      });
      deletedFarm = this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to approve farm deletion. Reason = ${getErrorMessage(error)}`);
      throw error;
    }

    try {
      const owner = await findFarmOwner(userService, deletedFarm.owner_user_id);
      const { subject, template } = farmRemovedEmail(deletedFarm.farm_name, owner.firstName);
      await emailService.sendEmail(owner.email, subject, template);
    } catch (error: unknown) {
      Logger.warn(
        `Farm deletion approved but failed to send confirmation email. Reason = ${getErrorMessage(error)}`
      );
    }

    return deletedFarm;
  }

  async denyFarmDeletion(farmId: string): Promise<FarmDTO> {
    try {
      const farm = await this.writeFarmInTransaction(farmId, (data) => {
        if (!data.deletion_requested_at) {
          throw new Error(`Farm with id ${farmId} has no pending deletion request.`);
        }
        return { ...data, deletion_requested_at: null, updatedAt: new Date().toISOString() };
      });
      return this.convertToFarmDTO(farmId, farm);
    } catch (error: unknown) {
      Logger.error(`Failed to deny farm deletion. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async getFarmDeletionRequests(): Promise<FarmDTO[]> {
    try {
      // A single-field range filter needs no composite index; deleted and archived
      // farms never carry a deletion_requested_at, the in-memory check is a guard.
      const snap = await this.farms().where('deletion_requested_at', '>', '').get();
      return snap.docs
        .map((doc) => ({ id: doc.id, data: doc.data() as FarmDoc }))
        .filter(({ data }) => !data.is_archived && data.status !== FarmStatus.DELETED)
        .map(({ id, data }) => this.convertToFarmDTO(id, data));
    } catch (error: unknown) {
      Logger.error(`Failed to get farm deletion requests. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  private getRejectedSnapshot(farm: FarmDoc, farmBeforeUpdate: FarmDTO): Partial<FarmDTO> {
    if (
      farm.rejection_snapshot &&
      typeof farm.rejection_snapshot === 'object' &&
      !Array.isArray(farm.rejection_snapshot)
    ) {
      return farm.rejection_snapshot;
    }
    return farmBeforeUpdate;
  }

  private generateFieldLevelDiffAgainstPersisted(
    previousSnapshot: Partial<FarmDTO>,
    currentFarm: FarmDTO,
    updatedPayload: Partial<FarmDoc>,
    questionLabels: Record<string, string>
  ): FarmFieldDiff[] {
    const diff: FarmFieldDiff[] = [];
    const keys = Object.keys(updatedPayload)
      .filter((key) => key !== 'answers')
      .sort();

    for (const key of keys) {
      if (EXCLUDED_RESUBMISSION_DIFF_FIELDS.has(key)) {
        continue;
      }

      if (updatedPayload[key as keyof FarmDoc] === undefined) {
        continue;
      }

      const previousValue = previousSnapshot[key as keyof FarmDTO];
      const currentValue = currentFarm[key as keyof FarmDTO];
      if (!this.valuesAreEqual(previousValue, currentValue)) {
        diff.push({
          field: key,
          previous: previousValue ?? null,
          current: currentValue,
        });
      }
    }

    if (updatedPayload.answers !== undefined) {
      diff.push(...this.diffCustomAnswers(previousSnapshot, currentFarm.answers, questionLabels));
    }

    return diff;
  }

  /**
   * Answers that also fill a farm field are already diffed as that field, so only
   * the form's other questions are compared here. Snapshots taken before answers
   * existed are rebuilt from their fields.
   */
  private diffCustomAnswers(
    previousSnapshot: Partial<FarmDTO>,
    current: FormAnswers,
    questionLabels: Record<string, string>
  ): FarmFieldDiff[] {
    const previous = previousSnapshot.answers ?? answersFromLegacyFields(previousSnapshot);
    const ids = [...new Set([...Object.keys(previous), ...Object.keys(current)])]
      .filter((id) => !LEGACY_QUESTION_IDS.has(id))
      .sort();
    return ids
      .filter((id) => !this.valuesAreEqual(previous[id], current[id]))
      .map((id) => ({
        field: questionLabels[id] ?? id,
        previous: previous[id] ?? null,
        current: current[id] ?? null,
      }));
  }

  private valuesAreEqual(a: unknown, b: unknown): boolean {
    // Checkbox answers are now stored in option order, but older farms kept them
    // in the order they were clicked, which isn't a change.
    const sortStrings = (value: unknown) =>
      Array.isArray(value) && value.every((entry) => typeof entry === 'string')
        ? [...value].sort()
        : value;
    return this.stableSerialize(sortStrings(a)) === this.stableSerialize(sortStrings(b));
  }

  private stableSerialize(value: unknown): string {
    if (value === null || value === undefined) {
      return 'null';
    }

    if (Array.isArray(value)) {
      return `[${value.map((entry) => this.stableSerialize(entry)).join(',')}]`;
    }

    if (typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
        a.localeCompare(b)
      );
      return `{${entries
        .map(([key, entryValue]) => `${JSON.stringify(key)}:${this.stableSerialize(entryValue)}`)
        .join(',')}}`;
    }

    return JSON.stringify(value);
  }

  private getRejectionReason(farm: FarmDoc): string {
    if (typeof farm.rejection_reason === 'string' && farm.rejection_reason.trim().length > 0) {
      return farm.rejection_reason.trim();
    }
    return 'Not provided';
  }

  private buildDiffEntries(diff: FarmFieldDiff[]): EmailChangeEntry[] {
    return diff.map((change) => ({
      field: this.formatFieldLabel(change.field),
      previous: this.formatDiffValue(change.previous),
      current: this.formatDiffValue(change.current),
    }));
  }

  private formatFieldLabel(field: string): string {
    return field
      .split('_')
      .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
      .join(' ');
  }

  private formatDiffValue(value: unknown): string {
    if (value === null || value === undefined) return '(none)';
    if (typeof value === 'string') return value.length > 0 ? value : '(empty)';
    return this.stableSerialize(value);
  }

  private async notifyAdminsAboutResubmission(
    farm: FarmDTO,
    previousReason: string,
    changes: EmailChangeEntry[]
  ): Promise<void> {
    try {
      const ownerName = await findOwnerName(userService, farm.owner_user_id);
      const { subject, template } = resubmissionEmail(
        farm.farm_name,
        ownerName,
        previousReason,
        changes
      );
      await emailService.sendEmail(ADMIN_RESUBMISSION_EMAIL, subject, template);
    } catch (error: unknown) {
      Logger.warn(
        `Farm resubmission email failed but update succeeded. Reason = ${getErrorMessage(error)}`
      );
    }
  }

  async getLatestActiveRejection(farmId: string): Promise<ActiveFarmRejectionDTO | null> {
    try {
      const snap = await this.rejections().where('farm_id', '==', farmId).get();
      const active = snap.docs
        .map((doc) => ({ id: doc.id, data: doc.data() as FarmRejectionDoc }))
        .filter(({ data }) => data.resolved_at == null)
        .sort((a, b) => b.data.created_at.localeCompare(a.data.created_at));

      if (!active.length) {
        return null;
      }

      const rejection = active[0];
      return {
        id: rejection.id,
        farm_id: rejection.data.farm_id,
        rejection_reason: rejection.data.rejection_reason,
        created_at: toIso(rejection.data.created_at),
      };
    } catch (error: unknown) {
      Logger.error(`Failed to get latest active rejection. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }

  async resubmitFarm(
    farmId: string,
    _resubmittedByUserId: string,
    input: UpdateFarmInput,
    isAdmin: boolean
  ): Promise<FarmDTO> {
    try {
      this.validateFarmOptionArrays(input);
      const answerUpdate =
        input.answers !== undefined ? await this.getAnswerUpdate(farmId, input.answers) : null;

      const farmRef = this.farms().doc(farmId);
      // Reads and writes both run inside the transaction so a concurrent write to the
      // farm or its rejections (e.g. an admin approving/rejecting it, or archiving it)
      // can't be silently overwritten by a batch built from a stale read.
      const next = await getFirestore().runTransaction(async (tx) => {
        const farmSnap = await tx.get(farmRef);
        if (!farmSnap.exists) {
          throw new Error(`Farm with id ${farmId} not found.`);
        }
        const farm = farmSnap.data() as FarmDoc;

        if (farm.is_archived && !isAdmin) {
          throw new ForbiddenError(
            'This farm is archived and cannot be edited. Please contact an administrator.'
          );
        }

        if (farm.status !== FarmStatus.REJECTED) {
          throw new Error(
            `Farm with id ${farmId} cannot be resubmitted because its status is ${farm.status}, not REJECTED.`
          );
        }

        const activeSnap = await tx.get(this.rejections().where('farm_id', '==', farmId));

        const updateValues = this.buildUpdateValues(farm, input, answerUpdate);
        const nextFarm: FarmDoc = {
          ...farm,
          ...updateValues,
          location: updateValues.location
            ? { lat: updateValues.location.lat, lng: updateValues.location.lng }
            : farm.location,
          status: FarmStatus.PENDING_APPROVAL,
          updatedAt: new Date().toISOString(),
        } as FarmDoc;

        tx.set(farmRef, nextFarm);

        const now = new Date().toISOString();
        for (const doc of activeSnap.docs) {
          const data = doc.data() as FarmRejectionDoc;
          if (data.resolved_at == null) {
            tx.update(doc.ref, {
              resolved_at: now,
              resolution_type: FarmRejectionResolutionType.RESUBMITTED,
            });
          }
        }

        return nextFarm;
      });

      const resubmittedFarm = this.convertToFarmDTO(farmId, next);
      await this.notifyAdminsAboutResubmission(resubmittedFarm, this.getRejectionReason(next), []);
      return resubmittedFarm;
    } catch (error: unknown) {
      Logger.error(`Failed to resubmit farm. Reason = ${getErrorMessage(error)}`);
      throw error;
    }
  }
}

export default FarmService;
