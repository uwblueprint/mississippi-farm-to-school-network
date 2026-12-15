import dotenv from 'dotenv';
dotenv.config();

import { initializeFirebaseAdmin } from '@/utilities/firebaseAdmin';
import { DEFAULT_FORM_SECTIONS } from '@/constants/defaultForm';
import { Collections, getFirestore } from '@/utilities/firestore';

async function main() {
  if (!initializeFirebaseAdmin()) {
    throw new Error('Firebase Admin not initialized — check backend/.env credentials');
  }

  await getFirestore().collection(Collections.formVersions).doc('v2').set({
    version: 2,
    sections: DEFAULT_FORM_SECTIONS,
    created_by: null,
    created_at: new Date().toISOString(),
  });
  console.log('Form v2 force-updated with current DEFAULT_FORM_SECTIONS.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
