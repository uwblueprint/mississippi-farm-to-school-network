import { browser } from '$app/environment';

import type { FarmLocation } from '$lib/types/farm';

export type GeolocationStatus =
	| 'idle'
	| 'requesting'
	| 'granted'
	| 'denied'
	| 'unavailable'
	| 'failed';

// A first location fix can be slow (especially on laptops), so a timeout is not a
// refusal: retry a few times before giving up.
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 2_000;
const POSITION_OPTIONS: PositionOptions = {
	enableHighAccuracy: false,
	timeout: 15_000,
	maximumAge: 300_000
};

let coords = $state<FarmLocation | null>(null);
let status = $state<GeolocationStatus>('idle');
let attempts = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let listeningForPermission = false;

export const userLocation = {
	get coords() {
		return coords;
	},
	get status() {
		return status;
	}
};

function locate() {
	clearTimeout(retryTimer);
	attempts += 1;
	status = 'requesting';
	navigator.geolocation.getCurrentPosition(
		(position) => {
			coords = { lat: position.coords.latitude, lng: position.coords.longitude };
			status = 'granted';
		},
		(error) => {
			if (error.code === error.PERMISSION_DENIED) {
				status = 'denied';
				return;
			}
			// Timed out or position unavailable: the user did allow location, so keep waiting.
			if (attempts < MAX_ATTEMPTS) {
				retryTimer = setTimeout(locate, RETRY_DELAY_MS);
			} else {
				status = 'failed';
			}
		},
		POSITION_OPTIONS
	);
}

// Picks up permission changes made after the first prompt (e.g. allowing location
// from the address bar), so distances appear without a page reload.
function listenForPermissionChanges() {
	if (listeningForPermission || !navigator.permissions?.query) return;
	listeningForPermission = true;
	navigator.permissions
		.query({ name: 'geolocation' })
		.then((permission) => {
			permission.addEventListener('change', () => {
				if (permission.state === 'granted' && status !== 'granted') {
					attempts = 0;
					locate();
				} else if (permission.state === 'denied') {
					clearTimeout(retryTimer);
					status = 'denied';
				}
			});
		})
		.catch(() => {
			// Permissions API not supported for geolocation in this browser; nothing to listen to.
		});
}

export function requestUserLocation() {
	if (!browser || status === 'requesting' || status === 'granted') return;

	if (!('geolocation' in navigator)) {
		status = 'unavailable';
		return;
	}

	listenForPermissionChanges();
	attempts = 0;
	locate();
}
