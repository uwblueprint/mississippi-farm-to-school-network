import type { User } from 'firebase/auth';

/**
 * The signed-in, email-verified user, set by the (protected) layout once Firebase has
 * answered. Child layouts render their shell (sidebar, header) right away and show an
 * in-page loader in the content area until this is set.
 */
let user = $state<User | null>(null);

export const session = {
	get user() {
		return user;
	}
};

export function setSessionUser(next: User | null): void {
	user = next;
}
