import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import {
  CreateFarmInput,
  FarmRejectionResolutionType,
  FarmStatus,
  FormQuestionType,
  Role,
} from '@/types';
import { FakeFirestore } from './helpers/fakeFirestore';

let mockFirestoreInstance: FakeFirestore;

jest.mock('@/utilities/firestore', () => ({
  ...jest.requireActual('@/utilities/firestore'),
  getFirestore: () => mockFirestoreInstance,
}));

const mockSendEmail = jest.fn();
jest.mock('@/services/implementations/emailService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ sendEmail: mockSendEmail })),
}));

const mockGetUserByFirebaseUid = jest.fn();
jest.mock('@/services/implementations/userService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    getUserByFirebaseUid: mockGetUserByFirebaseUid,
  })),
}));

import FarmService from '@/services/implementations/farmService';
import FormService from '@/services/implementations/formService';

const baseInput: CreateFarmInput = {
  farm_name: 'Test Farm',
  primary_phone: '555-555-5555',
  primary_email: 'farm@example.com',
  farm_address: '123 Farm Rd',
  usda_farm_id: 'usda-1',
  county: 'Hinds',
  location: { lat: 32.3, lng: -90.18 },
  formVersionId: 'v1',
  answers: {
    growing_practices: ['Conventional'],
    food_safety_certifications: ['Food Safety Plan in Place'],
    primary_contact_name: 'Test Contact',
    location_type: ['Mississippi Farm'],
  },
};

describe('FarmService (Firestore)', () => {
  let service: FarmService;

  beforeEach(() => {
    mockFirestoreInstance = new FakeFirestore();
    service = new FarmService();
    mockSendEmail.mockReset().mockResolvedValue(undefined);
    mockGetUserByFirebaseUid.mockReset().mockResolvedValue({
      id: 'owner-1',
      firebase_uid: 'owner-1',
      email: 'owner@example.com',
      role: Role.FARMER,
      is_verified: true,
      firstName: 'Owner',
      lastName: 'One',
      phone: null,
    });
  });

  describe('createFarm', () => {
    test('creates a farm and reserves its usda_farm_id', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      expect(farm.owner_user_id).toBe('owner-1');
      expect(farm.usda_farm_id).toBe('usda-1');
      expect(farm.status).toBe(FarmStatus.PENDING_APPROVAL);
    });

    test('rejects a second farm created with an already-used usda_farm_id', async () => {
      await service.createFarm('owner-1', baseInput);

      await expect(
        service.createFarm('owner-2', { ...baseInput, farm_name: 'Other Farm' })
      ).rejects.toThrow('Farm with that USDA farm ID already exists.');
    });

    test('two farms with different usda_farm_ids can both be created', async () => {
      await service.createFarm('owner-1', baseInput);
      await expect(
        service.createFarm('owner-2', { ...baseInput, usda_farm_id: 'usda-2' })
      ).resolves.toMatchObject({ usda_farm_id: 'usda-2' });
    });
  });

  describe('updateFarm usda_farm_id reassignment', () => {
    test('moving a farm to a usda_farm_id already used by another farm is rejected', async () => {
      const farmA = await service.createFarm('owner-1', baseInput);
      await service.createFarm('owner-2', { ...baseInput, usda_farm_id: 'usda-2' });

      await expect(service.updateFarm(farmA.id, { usda_farm_id: 'usda-2' }, false)).rejects.toThrow(
        'Farm with that USDA farm ID already exists.'
      );
    });

    test('a farm can be moved to a free usda_farm_id, freeing up the old one for reuse', async () => {
      const farmA = await service.createFarm('owner-1', baseInput);

      await service.updateFarm(farmA.id, { usda_farm_id: 'usda-new' }, false);

      // usda-1 should be free again for a new farm.
      await expect(
        service.createFarm('owner-2', { ...baseInput, usda_farm_id: 'usda-1' })
      ).resolves.toMatchObject({ usda_farm_id: 'usda-1' });
    });
  });

  describe('resubmitFarm', () => {
    test('emails the admins about the resubmission', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');
      mockSendEmail.mockClear();

      await service.resubmitFarm(farm.id, 'owner-1', { farm_name: 'Updated Farm Name' }, false);

      expect(mockSendEmail).toHaveBeenCalledTimes(1);
      expect(mockSendEmail).toHaveBeenCalledWith(
        'mfsn@uwblueprint.org',
        '[ACTION REQUIRED] Farm Fresh Map - Updated Farm Name was resubmitted',
        expect.objectContaining({
          ctaText: 'Review resubmission',
          reasonText: 'Missing details',
          isFarmerEmail: false,
        })
      );
    });

    test('moves a rejected farm back to PENDING_APPROVAL and resolves open rejections atomically', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      // createFarmRejection both records the rejection and flips the farm to REJECTED
      // (and emails the owner via the mocked userService/emailService above).
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');

      const resubmitted = await service.resubmitFarm(
        farm.id,
        'owner-1',
        { farm_name: 'Updated Farm Name' },
        false
      );

      expect(resubmitted.status).toBe(FarmStatus.PENDING_APPROVAL);
      expect(resubmitted.farm_name).toBe('Updated Farm Name');

      const rejection = await service.getLatestFarmRejectionByFarmId(farm.id);
      expect(rejection?.resolved_at).not.toBeNull();
      expect(rejection?.resolution_type).toBe(FarmRejectionResolutionType.RESUBMITTED);
    });

    test('throws when the farm is not currently REJECTED', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await expect(
        service.resubmitFarm(farm.id, 'owner-1', { farm_name: 'New Name' }, false)
      ).rejects.toThrow('not REJECTED');
    });

    test('a non-admin cannot resubmit an archived farm', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');
      await service.archiveFarm(farm.id);

      await expect(
        service.resubmitFarm(farm.id, 'owner-1', { farm_name: 'New Name' }, false)
      ).rejects.toThrow('archived');
    });

    test('an admin can resubmit an archived farm', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');
      await service.archiveFarm(farm.id);

      await expect(
        service.resubmitFarm(farm.id, 'owner-1', { farm_name: 'New Name' }, true)
      ).resolves.toMatchObject({ status: FarmStatus.PENDING_APPROVAL });
    });
  });

  describe('assertCanCreateFarm', () => {
    test('accepts a farm with an unused usda_farm_id', async () => {
      await expect(service.assertCanCreateFarm(baseInput)).resolves.toBeUndefined();
    });

    test('writes nothing, so the same farm can still be created afterwards', async () => {
      await service.assertCanCreateFarm(baseInput);

      await expect(service.createFarm('owner-1', baseInput)).resolves.toMatchObject({
        usda_farm_id: 'usda-1',
      });
    });

    test('rejects a usda_farm_id that is already taken', async () => {
      await service.createFarm('owner-1', baseInput);

      await expect(
        service.assertCanCreateFarm({ ...baseInput, farm_name: 'Other Farm' })
      ).rejects.toThrow('Farm with that USDA farm ID already exists.');
    });

    test('rejects answers with a choice the form does not have', async () => {
      const badInput = {
        ...baseInput,
        answers: { ...baseInput.answers, growing_practices: ['Not a real practice'] },
      };

      await expect(service.assertCanCreateFarm(badInput)).rejects.toThrow(
        "choices that don't exist"
      );
    });

    test('rejects answers that leave a required question empty', async () => {
      const badInput = {
        ...baseInput,
        answers: {
          food_safety_certifications: ['Food Safety Plan in Place'],
          primary_contact_name: 'Test Contact',
          location_type: ['Mississippi Farm'],
        },
      };

      await expect(service.assertCanCreateFarm(badInput)).rejects.toThrow(
        'Please answer: Growing Practices'
      );
    });

    test('rejects answers to a question the form does not have', async () => {
      const badInput = {
        ...baseInput,
        answers: { ...baseInput.answers, not_a_question: 'hello' },
      };

      await expect(service.assertCanCreateFarm(badInput)).rejects.toThrow(
        'Unknown questions in answers: not_a_question'
      );
    });

    test('rejects a farm filled in on a form version that is no longer published', async () => {
      const formService = new FormService();
      const v1 = await formService.getPublishedForm();
      await formService.saveForm('admin-1', v1.id, DEFAULT_FORM_SECTIONS);

      await expect(service.assertCanCreateFarm(baseInput)).rejects.toThrow(
        'The farm form has been updated since you opened it.'
      );
    });

    test('accepts a farm filled in on the newly published form version', async () => {
      const formService = new FormService();
      const v1 = await formService.getPublishedForm();
      const v2 = await formService.saveForm('admin-1', v1.id, DEFAULT_FORM_SECTIONS);

      await expect(
        service.assertCanCreateFarm({ ...baseInput, formVersionId: v2.id })
      ).resolves.toBeUndefined();
    });

    test('checks the form before the USDA farm ID, so both errors are reported the same way as createFarm', async () => {
      await service.createFarm('owner-1', baseInput);
      const staleAndTaken = { ...baseInput, formVersionId: 'v0' };

      await expect(service.assertCanCreateFarm(staleAndTaken)).rejects.toThrow(
        'The farm form has been updated since you opened it.'
      );
      await expect(service.createFarm('owner-2', staleAndTaken)).rejects.toThrow(
        'The farm form has been updated since you opened it.'
      );
    });
  });

  describe('createFarmRejection', () => {
    test('cannot reject a farm that is already approved', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.approveFarm(farm.id);

      await expect(service.createFarmRejection(farm.id, 'admin-1', 'Reason')).rejects.toThrow(
        'already been approved'
      );
    });
  });

  describe('updateFarm on a REJECTED farm outside resubmitFarm', () => {
    test('editing a rejected farm through updateFarm resolves the open rejection', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');

      const updated = await service.updateFarm(farm.id, { farm_name: 'A Whole New Name' }, false);

      expect(updated.status).toBe(FarmStatus.PENDING_APPROVAL);

      const rejection = await service.getLatestFarmRejectionByFarmId(farm.id);
      expect(rejection?.resolved_at).not.toBeNull();
      expect(rejection?.resolution_type).toBe(FarmRejectionResolutionType.RESUBMITTED);
      await expect(service.getLatestActiveRejection(farm.id)).resolves.toBeNull();
    });

    const resubmissionEmails = () =>
      mockSendEmail.mock.calls.filter(([to]) => to === 'mfsn@uwblueprint.org');

    test('saving an unchanged farm rejected before form answers existed keeps it rejected', async () => {
      const farm = await service.createFarm('owner-1', {
        ...baseInput,
        answers: {
          growing_practices: ['Conventional', 'Regenerative'],
          food_safety_certifications: ['Food Safety Plan in Place'],
          primary_contact_name: 'Test Contact',
          location_type: ['Mississippi Farm'],
        },
      });
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');

      // A farm and snapshot from before this change: no answers, and checkbox
      // picks stored in click order rather than option order.
      const ref = mockFirestoreInstance.collection('farms').doc(farm.id);
      const legacyFarm = (await ref.get()).data()!;
      const snapshot = { ...(legacyFarm.rejection_snapshot as Record<string, unknown>) };
      for (const doc of [legacyFarm, snapshot]) {
        delete doc.answers;
        delete doc.formVersionId;
        doc.growing_practices = ['Regenerative', 'Conventional'];
      }
      await ref.set({ ...legacyFarm, rejection_snapshot: snapshot });

      const updated = await service.updateFarm(
        farm.id,
        {
          answers: {
            growing_practices: ['Regenerative', 'Conventional'],
            food_safety_certifications: ['Food Safety Plan in Place'],
            primary_contact_name: 'Test Contact',
            location_type: ['Mississippi Farm'],
          },
        },
        false
      );

      expect(updated.status).toBe(FarmStatus.REJECTED);
      expect(resubmissionEmails()).toHaveLength(0);
    });

    test('a changed answer to an admin-added question is listed by its label', async () => {
      const formService = new FormService();
      const v1 = await formService.getPublishedForm();
      const v2 = await formService.saveForm(
        'admin-1',
        v1.id,
        DEFAULT_FORM_SECTIONS.map((section) =>
          section.id === 'other_details'
            ? {
                ...section,
                questions: [
                  ...section.questions,
                  {
                    id: 'q_acreage',
                    type: FormQuestionType.TEXT,
                    label: 'Acres farmed',
                    required: false,
                    placeholder: null,
                    helpText: null,
                    options: [],
                    exclusiveOptionId: null,
                    showIf: null,
                    lockedField: null,
                  },
                ],
              }
            : section
        )
      );
      const answers = { ...baseInput.answers, q_acreage: '10' };
      const farm = await service.createFarm('owner-1', {
        ...baseInput,
        formVersionId: v2.id,
        answers,
      });
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');

      const updated = await service.updateFarm(
        farm.id,
        { answers: { ...answers, q_acreage: '25' } },
        false
      );

      expect(updated.status).toBe(FarmStatus.PENDING_APPROVAL);
      const [[, , body]] = resubmissionEmails();
      expect(body.changes).toEqual([{ field: 'Acres farmed', previous: '10', current: '25' }]);
    });

    test('a non-admin cannot edit an archived farm', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.archiveFarm(farm.id);

      await expect(service.updateFarm(farm.id, { farm_name: 'New Name' }, false)).rejects.toThrow(
        'archived'
      );
    });
  });

  describe('deleteFarm / restoreFarm (soft delete)', () => {
    const createApprovedFarm = async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.approveFarm(farm.id);
      return farm;
    };

    test('deleteFarm sets status DELETED and records when and why', async () => {
      const farm = await createApprovedFarm();

      const deleted = await service.deleteFarm(farm.id, '  No longer participating  ');

      expect(deleted.status).toBe(FarmStatus.DELETED);
      expect(deleted.deletion_reason).toBe('No longer participating');
      expect(deleted.deleted_at).not.toBeNull();
    });

    test('a blank deletion reason is stored as null', async () => {
      const farm = await createApprovedFarm();

      const deleted = await service.deleteFarm(farm.id, '   ');

      expect(deleted.deletion_reason).toBeNull();
    });

    test('deleting an already-deleted farm keeps the original deletion', async () => {
      const farm = await createApprovedFarm();
      const first = await service.deleteFarm(farm.id, 'First reason');

      const second = await service.deleteFarm(farm.id, 'Second reason');

      expect(second.deleted_at).toBe(first.deleted_at);
      expect(second.deletion_reason).toBe('First reason');
    });

    test('a deleted farm is hidden from public listings, proximity search, and its owner', async () => {
      const farm = await createApprovedFarm();
      await service.deleteFarm(farm.id);

      await expect(
        service.getFarms(undefined, undefined, { status: FarmStatus.APPROVED, is_archived: false })
      ).resolves.toEqual([]);
      await expect(service.getFarmsByProximity(32.3, -90.18, 50)).resolves.toEqual([]);
      await expect(service.getFarmsByOwner('owner-1')).resolves.toEqual([]);
    });

    test('admins can list deleted farms by status', async () => {
      const farm = await createApprovedFarm();
      await service.deleteFarm(farm.id);

      const deleted = await service.getFarms(undefined, undefined, { status: FarmStatus.DELETED });

      expect(deleted.map((f) => f.id)).toEqual([farm.id]);
    });

    test('restoreFarm makes the farm active again and clears the deletion fields', async () => {
      const farm = await createApprovedFarm();
      await service.archiveFarm(farm.id);
      await service.deleteFarm(farm.id, 'Reason');

      const restored = await service.restoreFarm(farm.id);

      expect(restored).toMatchObject({
        status: FarmStatus.APPROVED,
        is_archived: false,
        deleted_at: null,
        deletion_reason: null,
      });
      const publicFarms = await service.getFarms(undefined, undefined, {
        status: FarmStatus.APPROVED,
        is_archived: false,
      });
      expect(publicFarms.map((f) => f.id)).toEqual([farm.id]);
    });

    test('restoreFarm puts a deleted pending application back in the pending queue', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.deleteFarm(farm.id);

      const restored = await service.restoreFarm(farm.id);

      expect(restored.status).toBe(FarmStatus.PENDING_APPROVAL);
    });

    test('restoreFarm does not approve a farm that was never deleted', async () => {
      const farm = await service.createFarm('owner-1', baseInput);

      const result = await service.restoreFarm(farm.id);

      expect(result.status).toBe(FarmStatus.PENDING_APPROVAL);
    });

    test('a non-admin cannot edit a deleted farm; an admin can', async () => {
      const farm = await createApprovedFarm();
      await service.deleteFarm(farm.id);

      await expect(service.updateFarm(farm.id, { farm_name: 'New Name' }, false)).rejects.toThrow(
        'deleted'
      );
      await expect(
        service.updateFarm(farm.id, { farm_name: 'Admin Rename' }, true)
      ).resolves.toMatchObject({ farm_name: 'Admin Rename', status: FarmStatus.DELETED });
    });

    test('a deleted farm cannot be approved or rejected', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.deleteFarm(farm.id);

      await expect(service.approveFarm(farm.id)).rejects.toThrow('deleted');
      await expect(service.createFarmRejection(farm.id, 'admin-1', 'Reason')).rejects.toThrow(
        'deleted'
      );
    });
  });

  describe('permanentlyDeleteFarm', () => {
    test('removes a deleted farm, its rejections, and frees its usda_farm_id', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.createFarmRejection(farm.id, 'admin-1', 'Missing details');
      await service.deleteFarm(farm.id);
      const storageKey = `farms/${farm.id}/img-1`;
      await mockFirestoreInstance
        .collection('images')
        .doc('img-1')
        .set({
          farm_id: farm.id,
          storage_key: storageKey,
          thumbnail_key: `${storageKey}-thumb`,
          index: 0,
        });
      await mockFirestoreInstance
        .collection('stored_files')
        .doc('img-1')
        .set({ farm_id: farm.id, storage_key: storageKey });

      await expect(service.permanentlyDeleteFarm(farm.id)).resolves.toEqual([
        storageKey,
        `${storageKey}-thumb`,
      ]);

      await expect(service.getFarmById(farm.id)).rejects.toThrow('not found');
      await expect(service.getLatestFarmRejectionByFarmId(farm.id)).resolves.toBeNull();
      const images = await mockFirestoreInstance
        .collection('images')
        .where('farm_id', '==', farm.id)
        .get();
      expect(images.empty).toBe(true);
      await expect(service.createFarm('owner-2', baseInput)).resolves.toMatchObject({
        usda_farm_id: 'usda-1',
      });
    });

    test('an archived farm can be permanently deleted', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.archiveFarm(farm.id);

      await expect(service.permanentlyDeleteFarm(farm.id)).resolves.toEqual([]);
      await expect(service.getFarmById(farm.id)).rejects.toThrow('not found');
    });

    test('an active farm cannot be permanently deleted', async () => {
      const farm = await service.createFarm('owner-1', baseInput);
      await service.approveFarm(farm.id);

      await expect(service.permanentlyDeleteFarm(farm.id)).rejects.toThrow(
        'Only deleted or archived farms'
      );
      await expect(service.getFarmById(farm.id)).resolves.toMatchObject({ id: farm.id });
    });
  });
});
