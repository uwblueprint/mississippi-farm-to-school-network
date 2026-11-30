import type { PageServerLoad } from './$types';
import { fetchAnnouncements } from '$lib/server/announcements';

// Streamed (not awaited) so the page shows its section loader instead of blocking navigation.
export const load: PageServerLoad = ({ fetch, cookies, params }) => {
	return {
		announcement: fetchAnnouncements(fetch, cookies).then(
			(announcements) => announcements.find((a) => a.id === params.id) ?? null
		)
	};
};
