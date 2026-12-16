import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getGraphqlUrl } from '$lib/server/graphql-url';
import { FARM_FIELDS, FARMS_QUERY } from '$lib/server/farm-fields';

const FARMS_BY_PROXIMITY_QUERY = `
	query FarmsByProximity($lat: Float!, $lng: Float!, $radiusKm: Float!) {
		farmsByProximity(lat: $lat, lng: $lng, radiusKm: $radiusKm) {
			${FARM_FIELDS}
		}
	}
`;

export const GET: RequestHandler = async ({ url, fetch }) => {
	const lat = url.searchParams.get('lat');
	const lng = url.searchParams.get('lng');
	const radiusKm = url.searchParams.get('radiusKm');

	const useProximity = lat !== null && lng !== null && radiusKm !== null;

	const headers: Record<string, string> = {
		'Content-Type': 'application/json'
	};

	const body = useProximity
		? {
				query: FARMS_BY_PROXIMITY_QUERY,
				variables: {
					lat: Number(lat),
					lng: Number(lng),
					radiusKm: Number(radiusKm)
				}
			}
		: { query: FARMS_QUERY };

	const res = await fetch(getGraphqlUrl(), {
		method: 'POST',
		headers,
		body: JSON.stringify(body)
	});

	const payload = await res.json();

	if (payload.errors) {
		return json({ ok: false, errors: payload.errors }, { status: 400 });
	}

	const farms = useProximity ? payload.data.farmsByProximity : payload.data.farms;
	// Cached by Vercel's CDN, not browsers. Keep well under the 60-minute expiry
	// of the signed image URLs in the response.
	return json(
		{ ok: true, farms },
		{ headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' } }
	);
};
