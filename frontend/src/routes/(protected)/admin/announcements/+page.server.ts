import type { PageServerLoad } from './$types';
import { fetchAnnouncements } from '$lib/server/announcements';

// Not awaited: SvelteKit streams the promise, so the page renders right away and shows its
// own section loader instead of the whole screen waiting on the request.
export const load: PageServerLoad = ({ fetch, cookies }) => {
	return { announcements: fetchAnnouncements(fetch, cookies) };
};
