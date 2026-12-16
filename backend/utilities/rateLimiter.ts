/**
 * Allows up to `limit` hits per key in each fixed window. Counts live in memory, so
 * they reset on restart and are not shared between server instances.
 */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  private nextCleanupAt = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number
  ) {}

  /** Records a hit and returns whether it is within the limit. */
  allow(key: string): boolean {
    const now = Date.now();
    this.removeExpired(now);

    const window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (window.count >= this.limit) return false;
    window.count += 1;
    return true;
  }

  private removeExpired(now: number): void {
    if (now < this.nextCleanupAt) return;
    for (const [key, { resetAt }] of this.windows) {
      if (resetAt <= now) this.windows.delete(key);
    }
    this.nextCleanupAt = now + this.windowMs;
  }
}
