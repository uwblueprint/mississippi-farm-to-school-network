import type { LayoutServerLoad } from './$types';
import { gqlRequest } from '$lib/server/graphql';

const ME_QUERY = `
  query Me {
    me {
      id
      email
      firstName
      lastName
      phone
      role
    }
  }
`;

// Server-rendered pages wait for this lookup, so a slow or waking backend must not
// hold the whole page back.
const ME_TIMEOUT_MS = 4000;

interface MeResponse {
	me: {
		id: string;
		email: string;
		firstName: string;
		lastName: string;
		phone: string;
		role: string;
	} | null;
}

export const load: LayoutServerLoad = async ({ fetch, cookies, depends }) => {
	// Lets a page refresh just the user, without rerunning its other loads.
	depends('app:user');

	const token = cookies.get('token');

	if (!token) {
		return { user: null };
	}

	// Any failure (network, timeout, GraphQL error, expired token) degrades to signed-out.
	try {
		const { me } = await gqlRequest<MeResponse>({
			query: ME_QUERY,
			token,
			fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(ME_TIMEOUT_MS) })
		});
		return { user: me ?? null };
	} catch {
		return { user: null };
	}
};
