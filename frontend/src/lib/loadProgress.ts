/**
 * The estimated percentage the loaders show under the circle. The browser can't tell how
 * much of a GraphQL response has arrived, so the number is driven by time against an
 * expected load time measured on this app. The loader disappears as soon as the content is ready.
 *
 * Measured locally in headless Chrome, empty cache, containers just restarted (/farms):
 *   cold: app rendered ~1.8s, data loaded ~3.5s after navigation start
 *   warm: app rendered ~0.7s, data loaded ~1.3-1.6s
 */

/** First visit: from navigation start until the page's data is in. app.html keeps its own copy. */
const COLD_LOAD_MS = 3500;
/** A loader that appears after the app is already running (client-side navigation, refetch). */
const IN_APP_LOAD_MS = 1600;

/** Linear to 90% at the expected time, then creeps toward 99% so a slow load never stalls. */
function estimatePercent(elapsedMs: number, budgetMs: number): number {
	const t = Math.max(0, elapsedMs) / budgetMs;
	if (t <= 1) return 90 * t;
	return 90 + 9 * (1 - Math.exp(-(t - 1) * 1.5));
}

// One "load" can span several spinners in a row (layout waits for the user, then the page
// waits for its data). They share a clock so the number keeps climbing instead of resetting.
let clientNavigated = false;
let live = 0;
let lastEndedAt = -Infinity;
/** A spinner appearing this soon after the last one went away continues the same load. */
const HANDOFF_MS = 250;
let loadStart = 0;
let loadBudget = COLD_LOAD_MS;

/** Called by the root layout on the first client-side navigation. */
export function markClientNavigation(): void {
	clientNavigated = true;
}

/** A spinner appeared. */
export function spinnerMounted(): void {
	if (live === 0 && performance.now() - lastEndedAt > HANDOFF_MS) {
		if (clientNavigated) {
			loadStart = performance.now();
			loadBudget = IN_APP_LOAD_MS;
		} else {
			// Still the first page load: count from navigation start, continuing the
			// number the boot loader in app.html was showing.
			loadStart = 0;
			loadBudget = COLD_LOAD_MS;
		}
	}
	live++;
}

/** A spinner is gone. */
export function spinnerDestroyed(): void {
	live = Math.max(0, live - 1);
	if (live === 0) lastEndedAt = performance.now();
}

export function currentPercent(): number {
	return estimatePercent(performance.now() - loadStart, loadBudget);
}
