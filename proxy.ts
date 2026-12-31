// Runs before every request: blocks crawlers and rate limits anonymous clients

import { NextRequest, NextResponse } from 'next/server';
import { clientIp, isCrawler } from '@/lib/security/client';
import { rateLimit } from '@/lib/security/rate-limit';
import { sessionEmail } from '@/lib/security/session';
import { nextWithContentSecurityPolicy, withContentSecurityPolicy } from '@/lib/content-security-policy';

// Requests per minute per IP for anonymous clients
const OVERALL_LIMIT = 120;
const DATA_LIMIT = 40;

export async function proxy(request: NextRequest) {
  if (isCrawler(request.headers.get('user-agent'))) {
    return withContentSecurityPolicy(new NextResponse('Forbidden', { status: 403 }));
  }

  if (await sessionEmail(request.headers.get('cookie'))) {
    return nextWithContentSecurityPolicy(request);
  }

  const ip = clientIp(request.headers.get('x-forwarded-for'));
  const { pathname } = request.nextUrl;
  const isData = /^\/api\/(recipes|menus|mcp)(\/|$)/.test(pathname);

  const retryAfter =
    rateLimit(`all:${ip}`, OVERALL_LIMIT) || (isData ? rateLimit(`data:${ip}`, DATA_LIMIT) : 0);

  if (retryAfter) {
    return withContentSecurityPolicy(NextResponse.json(
      { error: 'Too Many Requests', message: 'Rate limit exceeded' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    ));
  }

  return nextWithContentSecurityPolicy(request);
}

export const config = {
  matcher: ['/((?!_next/static|robots.txt|favicon.ico).*)'],
};
