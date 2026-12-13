/* global process, performance, fetch, console, URL */
// Usage: node scripts/measure-latency.mjs <baseUrl> [runs]
// Set TOKEN=<firebase id token> to include the signed-in pages (/admin, /farmer/farms).
// Set VERCEL_BYPASS=<secret> to measure a protected Vercel preview deployment.
// The first request to each target is excluded from p50/p95 so a cold start doesn't skew them.

const baseUrl = new URL(process.argv[2] ?? 'http://localhost:5173').origin;
const runs = Number(process.argv[3] ?? 20);
const token = process.env.TOKEN;
const headers = {
	...(token ? { cookie: `token=${token}` } : {}),
	...(process.env.VERCEL_BYPASS ? { 'x-vercel-protection-bypass': process.env.VERCEL_BYPASS } : {})
};

async function timed(path) {
	const start = performance.now();
	const res = await fetch(baseUrl + path, { headers, redirect: 'manual' });
	const body = await res.text();
	return { ms: performance.now() - start, status: res.status, body };
}

async function farmsPageData() {
	const start = performance.now();
	const { body, status } = await timed('/api/farms');
	const farms = JSON.parse(body).farms ?? [];
	// New list payload includes primary_image_url (cover). Old payload had images[] or
	// neither, and the page then fetched /api/farm-images per farm.
	const coverIncluded =
		farms.length === 0 || Object.prototype.hasOwnProperty.call(farms[0], 'primary_image_url');
	const needsImageRequests = !coverIncluded && farms.some((farm) => !farm.images);
	if (needsImageRequests) {
		await Promise.all(farms.map((farm) => timed(`/api/farm-images?farmId=${farm.id}`)));
	}
	return {
		ms: performance.now() - start,
		status,
		requests: needsImageRequests ? farms.length + 1 : 1
	};
}

function percentile(sorted, p) {
	return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

async function measure(name, fn) {
	const first = await fn();
	const samples = [];
	for (let i = 0; i < runs; i++) samples.push((await fn()).ms);
	samples.sort((a, b) => a - b);
	return {
		target: name,
		status: first.status,
		first: Math.round(first.ms),
		p50: Math.round(percentile(samples, 50)),
		p95: Math.round(percentile(samples, 95)),
		...(first.requests ? { requests: first.requests } : {})
	};
}

const warmup = await timed('/api/farms');
let farms;
try {
	farms = JSON.parse(warmup.body).farms ?? [];
} catch {
	console.error(`${baseUrl}/api/farms returned ${warmup.status} with non-JSON body:`);
	console.error(warmup.body.slice(0, 300));
	process.exit(1);
}
const sampleFarmId = farms[0]?.id;

const targets = [
	['GET /farms (HTML)', () => timed('/farms')],
	['GET /api/farms', () => timed('/api/farms')],
	['GET /api/announcements/live', () => timed('/api/announcements/live')],
	...(sampleFarmId
		? [['GET /api/farm-images (1 farm)', () => timed(`/api/farm-images?farmId=${sampleFarmId}`)]]
		: []),
	['/farms data (list + all images)', farmsPageData],
	...(token
		? [
				['GET /admin (HTML)', () => timed('/admin')],
				['GET /farmer/farms (HTML)', () => timed('/farmer/farms')]
			]
		: [])
];

console.log(`${baseUrl} — ${runs} runs per target, ${farms.length} farms`);
console.log(`First request (cold start if the backend was asleep): ${Math.round(warmup.ms)} ms\n`);
const results = [];
for (const [name, fn] of targets) results.push(await measure(name, fn));
console.table(results);
