import type { PageServerLoad } from './$types';
import { gqlRequest } from '$lib/server/graphql';
import { FARMS_QUERY } from '$lib/server/farm-fields';
import type { FarmDto } from '$lib/utils/farm-adapter';

// Past this the page is sent without farms and the browser fetches them, so a slow
// or waking backend shows a spinner instead of a blank page.
const FARMS_TIMEOUT_MS = 4000;

const MOBILE_USER_AGENT = /Mobi|Android|iPhone|iPod/i;

export const load: PageServerLoad = async ({ fetch, request, setHeaders }) => {
	// The mobile and desktop layouts are different components, chosen in the browser
	// by screen width; this guess lets the server render the likely one.
	const isMobileGuess =
		request.headers.get('sec-ch-ua-mobile') === '?1' ||
		MOBILE_USER_AGENT.test(request.headers.get('user-agent') ?? '');

	try {
		const { farms } = await gqlRequest<{ farms: FarmDto[] }>({
			query: FARMS_QUERY,
			fetch: (input, init) =>
				fetch(input, { ...init, signal: AbortSignal.timeout(FARMS_TIMEOUT_MS) })
		});
		// Lets the visitor's browser reuse these farms (also for in-app navigation back to
		// /farms) for a minute. `private` keeps shared caches out, since the HTML differs
		// by device. Only set on success, so a failed load is never cached.
		setHeaders({ 'cache-control': 'private, max-age=60' });
		return { farms, isMobileGuess };
	} catch {
		return { farms: null, isMobileGuess };
	}
};
