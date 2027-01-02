import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { gqlRequest } from '$lib/server/graphql';
import { isVisitorSurveyAnswer } from '$lib/utils/visitor-survey';

// Proxies map survey answers to the backend. Like /api/track-contact, the backend limits
// answers by visitor IP and only trusts the IP sent here because it comes with
// TRACKING_SECRET. Nothing identifying is stored with the answer.

const SUBMIT_MUTATION = `
	mutation SubmitVisitorSurvey($answer: VisitorSurveyAnswer!) {
		submitVisitorSurvey(answer: $answer)
	}
`;

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	let answer: unknown;
	try {
		({ answer } = await request.json());
	} catch {
		return new Response(null, { status: 400 });
	}
	if (!isVisitorSurveyAnswer(answer)) {
		return new Response(null, { status: 400 });
	}

	try {
		await gqlRequest<{ submitVisitorSurvey: boolean }>({
			query: SUBMIT_MUTATION,
			variables: { answer },
			headers: {
				'x-tracking-secret': env.TRACKING_SECRET ?? '',
				'x-client-ip': getClientAddress()
			}
		});
	} catch (error) {
		// Best-effort: the visitor has already been thanked, so never surface a failure.
		console.error('Failed to save survey answer', error);
	}

	return new Response(null, { status: 204 });
};
