import fetch from 'node-fetch';

import logger from '@/utilities/logger';
import { getErrorMessage } from '@/utilities/errorUtils';

const Logger = logger(__filename);

/**
 * Render's free tier spins the backend down after 15 minutes without inbound traffic
 * (https://render.com/docs/free), and the next visitor then waits for it to boot. Pinging
 * our own public URL every 10 minutes sends traffic back in through Render, so the timer
 * never runs out. It can't wake a service that's already asleep: the GitHub workflow
 * keep-backend-awake.yml is the backup for that.
 */
export const KEEP_AWAKE_INTERVAL_MS = 10 * 60_000;
const PING_TIMEOUT_MS = 30_000;
const HEALTH_PATH = '/.well-known/apollo/server-health';

/**
 * Starts pinging `baseUrl`'s health check. Render sets RENDER_EXTERNAL_URL automatically
 * (https://render.com/docs/environment-variables), so this only runs there, never locally.
 * Returns a function that stops it, or null when there's nothing to ping.
 */
export function startKeepAwake(
  baseUrl: string | undefined = process.env.RENDER_EXTERNAL_URL
): (() => void) | null {
  if (!baseUrl) return null;
  const url = baseUrl.replace(/\/+$/, '') + HEALTH_PATH;

  const timer = setInterval(() => {
    fetch(url, { signal: AbortSignal.timeout(PING_TIMEOUT_MS) })
      .then((res) => {
        if (!res.ok) Logger.warn(`Keep-awake ping got HTTP ${res.status}.`);
      })
      .catch((error) => {
        Logger.warn(`Keep-awake ping failed. Reason = ${getErrorMessage(error)}`);
      });
  }, KEEP_AWAKE_INTERVAL_MS);
  // Never the reason the process stays alive (e.g. in tests or on shutdown).
  timer.unref();

  return () => clearInterval(timer);
}
