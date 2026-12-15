import type { RequestHandler } from './$types';
import { gqlRequest } from '$lib/server/graphql';

// Proxies contact clicks to the backend and sets the session cookie used for de-duplication.

const SESSION_COOKIE = 'mfsn_sid';
const BACKEND_TIMEOUT_MS = 5_000;

const TRACK_MUTATION = `
	mutation TrackContactClick($farmId: ID!, $sessionId: String!) {
		trackContactClick(farmId: $farmId, sessionId: $sessionId)
	}
`;

export const POST: RequestHandler = async ({ request, cookies, fetch }) => {
	let farmId: unknown;
	try {
		({ farmId } = await request.json());
	} catch {
		return new Response(null, { status: 400 });
	}
	if (typeof farmId !== 'string' || farmId.length === 0 || farmId.length > 128) {
		return new Response(null, { status: 400 });
	}

	let sessionId = cookies.get(SESSION_COOKIE);
	if (!sessionId) {
		sessionId = crypto.randomUUID();
		cookies.set(SESSION_COOKIE, sessionId, { path: '/', httpOnly: true, sameSite: 'lax' });
	}

	try {
		await gqlRequest<{ trackContactClick: boolean }>({
			query: TRACK_MUTATION,
			variables: { farmId, sessionId },
			fetch: (input, init) =>
				fetch(input, { ...init, signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS) })
		});
	} catch (error) {
		// Best-effort: never surface a failure to the visitor.
		console.error('Failed to track contact click', error);
	}

	return new Response(null, { status: 204 });
};
