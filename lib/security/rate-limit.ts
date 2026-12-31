// Fixed-window, in-memory rate limiter. Relies on the app running as a single replica.

const WINDOW_MS = 60_000;
const MAX_KEYS = 10_000;

export const USER_REQUESTS_PER_MINUTE = 120;

const windows = new Map<string, { count: number; resetAt: number }>();

/** Returns 0 if the request is allowed, otherwise the seconds until it may be retried. */
export function rateLimit(key: string, limit: number, now = Date.now()): number {
  let entry = windows.get(key);
  if (!entry || entry.resetAt <= now) {
    if (windows.size >= MAX_KEYS) prune(now);
    entry = { count: 0, resetAt: now + WINDOW_MS };
    windows.set(key, entry);
  }
  entry.count++;
  return entry.count <= limit ? 0 : Math.ceil((entry.resetAt - now) / 1000);
}

function prune(now: number) {
  for (const [key, entry] of windows) {
    if (entry.resetAt <= now) windows.delete(key);
  }
  // Still full of live entries: drop the oldest so memory stays bounded
  for (const key of windows.keys()) {
    if (windows.size < MAX_KEYS) break;
    windows.delete(key);
  }
}
