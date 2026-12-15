import dotenv from 'dotenv';
dotenv.config();

import { initializeFirebaseAdmin } from '@/utilities/firebaseAdmin';
import FormService from '@/services/implementations/formService';

async function main() {
  if (!initializeFirebaseAdmin()) {
    throw new Error('Firebase Admin not initialized — check backend/.env credentials');
  }

  const formService = new FormService();
  await formService.seedV2IfNeeded();
  console.log('Form v2 seeded (or already existed).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
