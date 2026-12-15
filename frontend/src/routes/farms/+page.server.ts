import type { PageServerLoad } from './$types';
import { gqlRequest } from '$lib/server/graphql';
import { FARMS_QUERY } from '$lib/server/farm-fields';
import type { FarmDto } from '$lib/utils/farm-adapter';

// Past this the page is sent without farms and the browser fetches them, so a slow
// or waking backend shows a spinner instead of a blank page.
const FARMS_TIMEOUT_MS = 4000;

const MOBILE_USER_AGENT = /Mobi|Android|iPhone|iPod/i;

export const load: PageServerLoad = async ({ fetch, request, cookies, setHeaders }) => {
	// This response also carries the root layout's `user`, so a signed-in copy must
	// never be reused: not from the HTTP cache, and not from the back/forward cache
	// after sign-out. Farm-list caching lives on GET /api/farms, which has no user.
	if (cookies.get('token')) {
		setHeaders({ 'cache-control': 'private, no-store' });
	}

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
		return { farms, isMobileGuess };
	} catch {
		return { farms: null, isMobileGuess };
	}
};
