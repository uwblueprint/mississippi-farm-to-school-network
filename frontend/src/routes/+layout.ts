import { dev } from '$app/environment';
import { injectAnalytics } from '@vercel/analytics/sveltekit';

// Vercel Web Analytics: page views on every route. In dev it only logs to the console.
injectAnalytics({ mode: dev ? 'development' : 'production' });
