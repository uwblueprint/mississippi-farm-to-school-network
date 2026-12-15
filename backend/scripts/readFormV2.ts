import dotenv from 'dotenv';
dotenv.config();

import type { FormSection } from '@/types';
import { initializeFirebaseAdmin } from '@/utilities/firebaseAdmin';
import { Collections, getFirestore } from '@/utilities/firestore';

async function main() {
  initializeFirebaseAdmin();
  const doc = await getFirestore().collection(Collections.formVersions).doc('v2').get();
  if (!doc.exists) {
    console.log('v2 does not exist');
    return;
  }
  const data = doc.data() as { version: number; sections: FormSection[] };
  console.log('version:', data.version);
  for (const section of data.sections) {
    console.log('\nSection:', section.id);
    for (const q of section.questions) {
      console.log(' -', q.id, '|', q.label);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
