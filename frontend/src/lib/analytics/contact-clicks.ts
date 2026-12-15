// Fire-and-forget tracking for the map's "Contact Farm" button. Never throws, never
// awaits: the contact action must not wait on (or fail because of) analytics.

/** Matches the backend's duplicate window; skips requests it would ignore anyway. */
const CLIENT_DUPLICATE_WINDOW_MS = 2 * 60_000;

const lastSentAt = new Map<string, number>();

export function trackContactClick(farmId: string): void {
	const now = Date.now();
	if (now - (lastSentAt.get(farmId) ?? 0) < CLIENT_DUPLICATE_WINDOW_MS) return;
	lastSentAt.set(farmId, now);

	try {
		void fetch('/api/track-contact', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ farmId }),
			// Lets the request finish if the click navigates away (e.g. a mailto: link).
			keepalive: true
		}).catch(() => {});
	} catch {
		// Ignore: tracking must never affect the page.
	}
}
