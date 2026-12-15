import { FirebaseError } from 'firebase/app';
import {
	createUserWithEmailAndPassword,
	onIdTokenChanged,
	getIdTokenResult,
	sendEmailVerification,
	sendPasswordResetEmail,
	signInWithEmailAndPassword,
	signOut,
	type AuthError,
	type Unsubscribe,
	type User,
	type UserCredential
} from 'firebase/auth';
import { getFirebaseAuth } from '$lib/firebase';
import { gqlClient } from '$lib/graphqlClient';
import type { UserRole } from '$lib/types/admin';

// Comma-separated domains, no "@" (must match the backend's ADMIN_EMAIL_DOMAIN).
const ADMIN_EMAIL_DOMAINS: string[] = String(import.meta.env.VITE_PUBLIC_ADMIN_EMAIL_DOMAIN ?? '')
	.split(',')
	.map((domain) => domain.trim().toLowerCase())
	.filter(Boolean);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Cookie name expected by SvelteKit server routes (`create-farm`, `new-farm` layout). */
export const AUTH_TOKEN_COOKIE = 'token';

export type PasswordRequirement = {
	id: string;
	label: string;
	test: (password: string) => boolean;
};

export const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
	{ id: 'length', label: 'Minimum 8 characters', test: (p) => p.length >= 8 },
	{ id: 'uppercase', label: '1 uppercase letter', test: (p) => /[A-Z]/.test(p) },
	{ id: 'number', label: '1 number', test: (p) => /[0-9]/.test(p) },
	{ id: 'symbol', label: '1 symbol', test: (p) => /[^A-Za-z0-9]/.test(p) }
];

const FIREBASE_AUTH_ERRORS: Record<string, string> = {
	'auth/invalid-email': 'Please enter a valid email address.',
	'auth/user-disabled': 'This account has been disabled.',
	'auth/user-not-found': 'No account found with this email.',
	'auth/wrong-password': 'Incorrect password. Please try again.',
	'auth/invalid-credential': 'Invalid email or password. Please try again.',
	'auth/too-many-requests': 'Too many attempts. Please try again later.',
	'auth/network-request-failed': 'Network error. Check your connection and try again.',
	'auth/email-already-in-use': 'An account with this email already exists.',
	'auth/weak-password': 'Password is too weak. Please meet all requirements below.',
	'auth/invalid-action-code': 'This verification link is invalid or has already been used.',
	'auth/expired-action-code': 'This verification link has expired. Please request a new one.'
};

const LOGIN_PASSWORD_ERROR_CODES = new Set([
	'auth/wrong-password',
	'auth/invalid-credential',
	'auth/user-not-found'
]);

export const EMAIL_ALREADY_IN_USE_ERROR = 'An account with this email already exists.';

export type LoginFieldError = {
	field: 'email' | 'password';
	message: string;
};

export function isEmailValid(email: string): boolean {
	return email.length > 0 && EMAIL_REGEX.test(email);
}

export function isPasswordValid(password: string): boolean {
	return PASSWORD_REQUIREMENTS.every((requirement) => requirement.test(password));
}

export function getAuthErrorMessage(error: unknown): string {
	if (isAuthError(error)) {
		return FIREBASE_AUTH_ERRORS[error.code] ?? error.message;
	}

	return 'Something went wrong. Please try again.';
}

export function getLoginFieldError(error: unknown): LoginFieldError | null {
	if (!isAuthError(error)) {
		return null;
	}

	if (LOGIN_PASSWORD_ERROR_CODES.has(error.code)) {
		return { field: 'password', message: 'Invalid email or password' };
	}

	return null;
}

export function isEmailAlreadyInUseError(error: unknown): boolean {
	return isAuthError(error) && error.code === 'auth/email-already-in-use';
}

function isAuthError(error: unknown): error is AuthError {
	return error instanceof FirebaseError && error.code.startsWith('auth/');
}

export function isAdminEmail(email: string): boolean {
	const normalized = email.trim().toLowerCase();
	return ADMIN_EMAIL_DOMAINS.some((domain) => normalized.endsWith(`@${domain}`));
}

export async function getPostAuthDestination(user: User): Promise<string> {
	if ((await resolveUserRole(user)) === 'ADMIN') {
		return '/admin';
	}

	// New farmers get the onboarding tour on the farms dashboard.
	return '/farmer';
}

/**
 * Resolves the signed-in user's role. The `role` custom claim is authoritative once the
 * backend provisions it; a verified admin-domain email is ADMIN, matching the backend.
 * This only drives routing; the backend enforces access.
 */
export async function resolveUserRole(user: User): Promise<UserRole> {
	if (user.emailVerified && isAdminEmail(user.email ?? '')) {
		return 'ADMIN';
	}

	const { claims } = await getIdTokenResult(user);
	const claimedRole = typeof claims.role === 'string' ? claims.role.toUpperCase() : null;

	if (claimedRole === 'ADMIN' || claimedRole === 'FARMER') {
		return claimedRole;
	}

	return 'FARMER';
}

/** Best-effort display name for the signed-in admin, falling back to the email local part. */
export function getDisplayName(user: User): string {
	return user.displayName?.trim() || (user.email ?? '').split('@')[0] || 'Admin';
}

export async function loginWithEmail(email: string, password: string): Promise<UserCredential> {
	const auth = getFirebaseAuth();
	return signInWithEmailAndPassword(auth, email, password);
}

export async function signupWithEmail(email: string, password: string): Promise<UserCredential> {
	const auth = getFirebaseAuth();
	return createUserWithEmailAndPassword(auth, email, password);
}

export async function sendEmailVerificationHandler(user?: User) {
	const sentByBackend = await gqlClient(
		'mutation SendMyVerificationEmail { sendMyVerificationEmail }'
	).then(
		() => true,
		() => false
	);
	if (sentByBackend) return;

	const auth = getFirebaseAuth();
	const targetUser = user ?? auth.currentUser;

	if (!targetUser) {
		throw new Error('No signed-in user.');
	}

	return sendEmailVerification(targetUser, {
		url: `${window.location.origin}/verify-email/success`
	});
}

export async function sendPasswordResetEmailHandler(email: string) {
	const auth = getFirebaseAuth();
	return sendPasswordResetEmail(auth, email, {
		url: `${window.location.origin}/reset-password/success`
	});
}

export function setAuthTokenCookie(idToken: string): void {
	const secure =
		typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
	document.cookie = `${AUTH_TOKEN_COOKIE}=${encodeURIComponent(idToken)}; path=/; Max-Age=3600; SameSite=Lax${secure}`;
}

export function clearAuthTokenCookie(): void {
	const secure =
		typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
	document.cookie = `${AUTH_TOKEN_COOKIE}=; path=/; Max-Age=0; SameSite=Lax${secure}`;
}

export async function syncAuthTokenCookie(user: User | null): Promise<void> {
	if (!user) {
		clearAuthTokenCookie();
		return;
	}

	const idToken = await user.getIdToken();
	setAuthTokenCookie(idToken);
}

/**
 * Re-sync the `token` cookie right before calling a cookie-authenticated server route
 * (/api/create-farm, /api/farm-images/*, /api/update-farm). onIdTokenChanged only fires
 * when Firebase refreshes on its own schedule, so a backgrounded tab can hold an expired
 * cookie; getIdToken() refreshes the token first if it is near expiry.
 */
export async function refreshAuthTokenCookie(): Promise<void> {
	const user = getFirebaseAuth().currentUser;
	if (user) setAuthTokenCookie(await user.getIdToken());
}

/** `onSynced` runs after each sync, once the cookie matches the Firebase user. */
export function subscribeAuthTokenCookie(onSynced?: (user: User | null) => void): Unsubscribe {
	const auth = getFirebaseAuth();
	return onIdTokenChanged(auth, (user) => {
		void syncAuthTokenCookie(user).then(() => onSynced?.(user));
	});
}

export async function logout(): Promise<void> {
	const auth = getFirebaseAuth();
	clearAuthTokenCookie();
	await signOut(auth);
}
