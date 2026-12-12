// Must stay the first import: the resolver modules imported below read process.env
// (e.g. the storage bucket name) when they load.
import 'dotenv/config';
import { ApolloServer } from 'apollo-server';
import * as admin from 'firebase-admin';

import executableSchema from '@/graphql';
import { requestTimingPlugin } from '@/middlewares/requestTiming';
import { initializeFirebaseAdmin } from '@/utilities/firebaseAdmin';

const PORT = process.env.PORT || 3000;

const firebaseReady = initializeFirebaseAdmin();

const server = new ApolloServer({
  schema: executableSchema,
  plugins: [requestTimingPlugin],
  context: async ({ req }) => {
    const authHeader = req.headers.authorization || '';
    let firebaseUid: string | undefined;

    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        if (!firebaseReady || !admin.apps.length) {
          throw new Error('Firebase Admin is not initialized');
        }
        const decodedToken = await admin.auth().verifyIdToken(token);
        firebaseUid = decodedToken.uid;
      } catch (error) {
        console.error('Error verifying Firebase token:', error, '\n');
      }
    }

    return { req, firebaseUid };
  },
});

server.listen({ port: Number(PORT) }).then(({ url }: { url: string }) => {
  console.log(`🚀 Server is running at ${url} (booted in ${process.uptime().toFixed(2)}s)`);
  if (firebaseReady) {
    console.log('Firebase Admin initialized (Auth + Firestore + Storage).');
  } else {
    console.warn(
      'Firebase Admin missing credentials — Auth/Firestore calls will fail until backend/.env is configured.'
    );
  }
});
