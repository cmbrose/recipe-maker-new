import { getToken } from 'next-auth/jwt';

/** Email of the signed-in user, verified from the session cookie, or null. */
export async function sessionEmail(cookie: string | null | undefined): Promise<string | null> {
  const secret = process.env.AUTH_SECRET;
  if (!cookie?.includes('authjs.session-token') || !secret) return null;

  try {
    const token = await getToken({
      req: { headers: { cookie } },
      secret,
      secureCookie: cookie.includes('__Secure-authjs.session-token'),
    });
    return token?.email ?? null;
  } catch {
    return null;
  }
}
