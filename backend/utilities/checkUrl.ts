import { URL } from 'node:url';
import { UserInputError } from 'apollo-server';
import fetch from 'node-fetch';
import { useAgent } from 'request-filtering-agent';
import { withProtocol } from '@/utilities/formAnswers';

const USER_AGENT = 'Mozilla/5.0 (compatible; MFSN-LinkCheck/1.0)';
/** Time for the link as typed (or with https:// added). */
export const CHECK_MS = 5000;
/** Extra time to try http:// when a link typed without a protocol fails over https. */
export const HTTP_FALLBACK_MS = 3000;

/** Whether the page loads (2xx or 3xx) within `ms`. */
async function loads(href: string, ms: number): Promise<boolean> {
  // One deadline for the whole request, redirects included.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);

  try {
    // GET, like a visitor's browser: many sites reject or mishandle HEAD. We hang up as
    // soon as the status arrives, so it costs about the same.
    const response = await fetch(href, {
      method: 'GET',
      // The agent refuses to connect to private addresses, on every redirect too.
      agent: (hop) => useAgent(hop.href),
      headers: { 'user-agent': USER_AGENT },
      follow: 5,
      signal: controller.signal,
    });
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

/**
 * Returns the link that loads (2xx or 3xx), or null when none does (4xx, 5xx, timeout,
 * unknown domain, or a localhost or private address, directly, through DNS, or through a
 * redirect). A link typed without a protocol is tried with https://, then http://, so the
 * caller can tell when a site only works over http. Throws UserInputError for links that
 * aren't http(s).
 */
export async function checkUrl(input: string): Promise<string | null> {
  const trimmed = input.trim();
  const typedProtocol = /^[a-z][\w+.-]*:\/\//i.test(trimmed);
  let url: URL;
  try {
    // Another scheme (ftp://, file://) mustn't become https://ftp://...
    url = new URL(typedProtocol ? trimmed : withProtocol(trimmed));
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UserInputError('Only http and https links can be checked.');
  }

  if (await loads(url.href, CHECK_MS)) return url.href;
  // Don't swap a protocol the farmer typed.
  if (typedProtocol) return null;
  url.protocol = 'http:';
  return (await loads(url.href, HTTP_FALLBACK_MS)) ? url.href : null;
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
