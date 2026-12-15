import { browser } from '$app/environment';
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
	browserLocalPersistence,
	browserSessionPersistence,
	getAuth,
	indexedDBLocalPersistence,
	initializeAuth,
	type Auth
} from 'firebase/auth';

const firebaseConfig = {
	apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
	authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
	projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
	storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
};

let app: FirebaseApp | undefined;
let auth: Auth | undefined;

export function getFirebaseAuth(): Auth {
	if (!browser) {
		throw new Error('Firebase Auth is only available in the browser');
	}

	if (!auth) {
		const existing = getApps()[0];
		app = existing ?? initializeApp(firebaseConfig);
		// Same persistence as getAuth(), but without browserPopupRedirectResolver: that
		// resolver eagerly loads a ~93 KB iframe.js from the auth domain on every page.
		// Pass it to signInWithPopup/signInWithRedirect if those are ever added.
		auth = existing
			? getAuth(app)
			: initializeAuth(app, {
					persistence: [
						indexedDBLocalPersistence,
						browserLocalPersistence,
						browserSessionPersistence
					]
				});
	}

	return auth;
}
