import { URL } from 'node:url';
import { UserInputError } from 'apollo-server';
import fetch from 'node-fetch';
import { useAgent } from 'request-filtering-agent';
import { withProtocol } from '@/utilities/formAnswers';

const USER_AGENT = 'Mozilla/5.0 (compatible; MFSN-LinkCheck/1.0)';

/**
 * True when the link loads (2xx or 3xx), false when it doesn't (4xx, 5xx, timeout,
 * unknown domain). Links missing a protocol get https://. Throws UserInputError for
 * links that may not be checked: not http(s), or pointing at localhost or a private
 * address (directly, through DNS, or through a redirect).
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

  // The agent refuses to connect to private addresses, on every redirect too.
  const load = (method: 'HEAD' | 'GET') =>
    fetch(url.href, {
      method,
      agent: (hop) => useAgent(hop.href),
      headers: { 'user-agent': USER_AGENT },
      timeout: 5000,
      follow: 5,
    });

  try {
    let response = await load('HEAD');
    // Some sites don't allow HEAD requests; ask again the normal way.
    if (response.status === 403 || response.status === 405) response = await load('GET');
    return response.status >= 200 && response.status < 400;
  } catch (error) {
    if (/is not allowed/.test((error as Error).message)) {
      throw new UserInputError('This link points to a private address.');
    }
    return false; // Timeouts, unknown domains, TLS errors.
  }
}
