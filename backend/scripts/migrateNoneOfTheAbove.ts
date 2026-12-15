import dotenv from 'dotenv';
dotenv.config();

import { initializeFirebaseAdmin } from '@/utilities/firebaseAdmin';
import { Collections, getFirestore } from '@/utilities/firestore';

function replaceInArray(arr: unknown): unknown {
  if (!Array.isArray(arr)) return arr;
  return arr.map((item) => (item === 'None of the above' ? 'Other' : item));
}

async function main() {
  if (!initializeFirebaseAdmin()) {
    throw new Error('Firebase Admin not initialized — check backend/.env credentials');
  }

  const db = getFirestore();
  const snapshot = await db.collection(Collections.farms).get();

  console.log(`Found ${snapshot.docs.length} farm(s) to check.`);

  let checked = 0;
  let updated = 0;

  for (const doc of snapshot.docs) {
    checked++;
    const data = doc.data() as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    for (const field of ['growing_practices', 'food_safety_certifications'] as const) {
      const original = data[field];
      const replaced = replaceInArray(original);
      if (JSON.stringify(replaced) !== JSON.stringify(original)) {
        updates[field] = replaced;
      }
    }

    const answers = data.answers as Record<string, unknown> | undefined;
    if (answers && typeof answers === 'object') {
      const updatedAnswers: Record<string, unknown> = { ...answers };
      let answersChanged = false;
      for (const field of ['growing_practices', 'food_safety_certifications'] as const) {
        const original = answers[field];
        const replaced = replaceInArray(original);
        if (JSON.stringify(replaced) !== JSON.stringify(original)) {
          updatedAnswers[field] = replaced;
          answersChanged = true;
        }
      }
      if (answersChanged) updates.answers = updatedAnswers;
    }

    if (Object.keys(updates).length > 0) {
      await db.collection(Collections.farms).doc(doc.id).update(updates);
      updated++;
      console.log(`Updated farm ${doc.id} (${(data.farm_name as string) ?? 'unknown'})`);
    }
  }

  console.log(`\nDone. Checked: ${checked}, updated: ${updated}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
