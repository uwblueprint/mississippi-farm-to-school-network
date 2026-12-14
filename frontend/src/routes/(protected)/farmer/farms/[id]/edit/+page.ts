import type { PageLoad } from './$types';
import { loadEditFarm } from '$lib/editFarmData';

// Not awaited, so navigating here never waits on the farm request: the page renders
// immediately and shows its in-page loader until this resolves.
export const load: PageLoad = ({ params }) => {
	const farm = loadEditFarm(params.id);
	// The page handles failures; this just stops it counting as an unhandled rejection
	// before the page has subscribed.
	farm.catch(() => {});
	return { farm };
};
