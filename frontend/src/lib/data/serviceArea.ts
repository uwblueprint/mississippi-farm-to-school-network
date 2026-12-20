/**
 * Where listed farms can be: Mississippi, plus the states bordering it, for farms there
 * that sell or deliver to Mississippi.
 */
export const HOME_STATE = 'MS';

const SERVICE_STATES = [HOME_STATE, 'AL', 'AR', 'LA', 'TN'];

/** [west, south, east, north] around every service state. Also covers parts of others. */
export const SERVICE_AREA_BBOX: [number, number, number, number] = [-94.62, 28.9, -81.64, 36.69];

/** Middle of Mississippi. Searches favor results near it, so in-state matches come first. */
export const SERVICE_AREA_CENTER = { longitude: -89.7, latitude: 32.7 };

export function isServiceState(stateCode: string | null | undefined): boolean {
	return !!stateCode && SERVICE_STATES.includes(stateCode.toUpperCase());
}
