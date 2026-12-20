import { createHash, timingSafeEqual } from 'crypto';
import { IncomingMessage } from 'http';
import { ForbiddenError } from 'apollo-server';

// Must match the headers sent by the frontend's tracking routes (e.g. /api/track-contact).
const SECRET_HEADER = 'x-tracking-secret';
const CLIENT_IP_HEADER = 'x-client-ip';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Returns the visitor's IP as reported by the frontend server. The GraphQL API is
 * public, so the header is only trusted alongside the shared TRACKING_SECRET; calls
 * without it are rejected, as is everything when the secret isn't configured.
 */
export function getTrackedClientIp(req: IncomingMessage): string {
  const expected = process.env.TRACKING_SECRET;
  const secret = req.headers[SECRET_HEADER];
  const clientIp = req.headers[CLIENT_IP_HEADER];

  if (
    !expected ||
    typeof secret !== 'string' ||
    !timingSafeEqual(digest(secret), digest(expected)) ||
    typeof clientIp !== 'string' ||
    !clientIp
  ) {
    throw new ForbiddenError('Not allowed to send tracking data.');
  }
  return clientIp;
}
