// Fire-and-forget: the contact action must never wait on or fail because of tracking.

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
			keepalive: true
		}).catch(() => {});
	} catch {
		// Ignore.
	}
}
