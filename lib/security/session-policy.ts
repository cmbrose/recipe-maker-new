export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function isSessionCurrent(signedInAt: unknown, now = Date.now()): boolean {
  return typeof signedInAt === 'number' &&
    Number.isFinite(signedInAt) &&
    signedInAt <= now &&
    now - signedInAt < SESSION_MAX_AGE_SECONDS * 1000;
}
