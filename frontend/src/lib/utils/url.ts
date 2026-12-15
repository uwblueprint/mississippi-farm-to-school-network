/**
 * Adds https:// to a link saved without a protocol (e.g. "example.com"). Without one,
 * the browser treats the link as a page on our own site.
 */
export function withProtocol(url: string): string {
	const trimmed = url.trim();
	return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
