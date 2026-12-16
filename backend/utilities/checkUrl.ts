import { URL } from 'node:url';
import { UserInputError } from 'apollo-server';
import fetch from 'node-fetch';
import { useAgent } from 'request-filtering-agent';
import { withProtocol } from '@/utilities/formAnswers';

const USER_AGENT = 'Mozilla/5.0 (compatible; MFSN-LinkCheck/1.0)';
const DEADLINE_MS = 5000;

/**
 * True when the link loads (2xx or 3xx), false when it doesn't (4xx, 5xx, timeout,
 * unknown domain, or a localhost or private address, directly, through DNS, or through a
 * redirect). Links missing a protocol get https://. Throws UserInputError for links that
 * aren't http(s).
 */
export async function checkUrl(input: string): Promise<boolean> {
  const trimmed = input.trim();
  let url: URL;
  try {
    // Another scheme (ftp://, file://) mustn't become https://ftp://...
    url = new URL(/^[a-z][\w+.-]*:\/\//i.test(trimmed) ? trimmed : withProtocol(trimmed));
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UserInputError('Only http and https links can be checked.');
  }

  // One deadline for the whole check: both requests and every redirect.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEADLINE_MS);

  // The agent refuses to connect to private addresses, on every redirect too.
  const load = (method: 'HEAD' | 'GET') =>
    fetch(url.href, {
      method,
      agent: (hop) => useAgent(hop.href),
      headers: { 'user-agent': USER_AGENT },
      follow: 5,
      signal: controller.signal,
    });

  try {
    let response = await load('HEAD');
    // Some sites don't allow HEAD requests; ask again the normal way.
    if (response.status === 403 || response.status === 405) response = await load('GET');
    return response.status >= 200 && response.status < 400;
  } catch {
    // Timeouts, unknown domains, TLS errors, and private addresses, which get the same
    // answer so the check doesn't reveal which internal hostnames exist.
    return false;
  } finally {
    clearTimeout(timer);
    // We only need the status: close the connection instead of leaving the body unread.
    controller.abort();
  }
}

export const LINK_CHECKS_PER_MINUTE = 20;
const recentLinkChecks = new Map<string, number[]>();

/**
 * Counts a link check for this user and returns false once they've made
 * LINK_CHECKS_PER_MINUTE in the last minute. Kept in memory, so it resets on restart.
 */
export function takeLinkCheckSlot(userId: string, now = Date.now()): boolean {
  recentLinkChecks.forEach((times, id) => {
    const recent = times.filter((t) => now - t < 60_000);
    if (recent.length) recentLinkChecks.set(id, recent);
    else recentLinkChecks.delete(id);
  });
  const recent = recentLinkChecks.get(userId) ?? [];
  if (recent.length >= LINK_CHECKS_PER_MINUTE) return false;
  recentLinkChecks.set(userId, [...recent, now]);
  return true;
}
