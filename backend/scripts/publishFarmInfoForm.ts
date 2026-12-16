import dotenv from 'dotenv';
dotenv.config();

import FormService from '@/services/implementations/formService';
import { FormQuestion } from '@/types';
import { withFarmInfoQuestions } from '@/utilities/farmInfoForm';
import { initializeFirebaseAdmin } from '@/utilities/firebaseAdmin';
import { allQuestions, normalizeFormSections } from '@/utilities/formAnswers';

// Publishes the next form version with the farm info questions added to the
// current one. Existing versions, and the farms on them, are never changed.
//
//   npx tsx scripts/publishFarmInfoForm.ts                              preview only
//   npx tsx scripts/publishFarmInfoForm.ts --publish=v3 --admin=<uid>   publish on top of v3
//
// Publish only after the backend and frontend that read these answers are live.

const arg = (name: string) =>
  process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);

const describe = (q: FormQuestion) =>
  [
    `${q.id}: "${q.label}" ${q.type}${q.required ? ' (required)' : ''}`,
    q.options.length ? `[${q.options.map((option) => option.label).join(', ')}]` : '',
    q.showIf ? `shown for ${q.showIf.questionId}: ${q.showIf.optionIds.join(', ') || 'any'}` : '',
  ]
    .filter(Boolean)
    .join(' ');

async function main() {
  if (!initializeFirebaseAdmin()) {
    throw new Error('Firebase Admin not initialized — check backend/.env credentials');
  }
  const forms = new FormService();
  const current = await forms.getPublishedForm();
  const sections = normalizeFormSections(withFarmInfoQuestions(current.sections));

  const before = new Map(allQuestions(current.sections).map((q) => [q.id, describe(q)]));
  const after = allQuestions(sections);
  const changes = after.flatMap((q) => {
    const old = before.get(q.id);
    if (old === describe(q)) return [];
    return old ? [`~ ${old}\n    -> ${describe(q)}`] : [`+ ${describe(q)}`];
  });
  const removed = [...before.keys()].filter((id) => !after.some((q) => q.id === id));

  console.log(`Project: ${process.env.FIREBASE_PROJECT_ID}. Published form: ${current.id}.`);
  if (changes.length === 0 && removed.length === 0) {
    console.log('The published form already has these questions. Nothing to do.');
    return;
  }
  console.log([...changes, ...removed.map((id) => `- ${id}`)].join('\n'));

  const base = arg('publish');
  if (!base) {
    console.log(`\nPreview only. To publish, add --publish=${current.id} --admin=<your uid>.`);
    return;
  }
  const adminId = arg('admin');
  if (!adminId) throw new Error('--admin=<uid> is required to publish.');
  // saveForm refuses if someone published a newer version since the preview.
  const saved = await forms.saveForm(adminId, base, sections);
  console.log(`\nPublished ${saved.id}.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
