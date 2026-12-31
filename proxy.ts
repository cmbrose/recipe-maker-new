// Runs before every request: blocks crawlers and rate limits anonymous clients

import { NextRequest, NextResponse } from 'next/server';
import { clientIp, isCrawler } from '@/lib/security/client';
import { rateLimit, USER_REQUESTS_PER_MINUTE } from '@/lib/security/rate-limit';
import { sessionEmail } from '@/lib/security/session';
import { nextWithContentSecurityPolicy, withContentSecurityPolicy } from '@/lib/content-security-policy';
import { assertBodySize, RequestBodyTooLargeError } from '@/lib/security/body-limit';
import { bodyTooLargeResponse, rateLimitResponse } from '@/lib/utils/api-response';

// Requests per minute per IP for anonymous clients
const OVERALL_LIMIT = 120;
const DATA_LIMIT = 40;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (process.env.WRITE_FREEZE === 'true' &&
      !['/api/live', '/api/health', '/api/ready'].includes(pathname)) {
    return withContentSecurityPolicy(new NextResponse('Temporarily unavailable for maintenance', {
      status: 503,
      headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
    }));
  }

  if (request.headers.has('next-action')) {
    return withContentSecurityPolicy(new NextResponse('Forbidden', { status: 403 }));
  }

  if (isCrawler(request.headers.get('user-agent'))) {
    return withContentSecurityPolicy(new NextResponse('Forbidden', { status: 403 }));
  }

  const email = await sessionEmail(request.headers.get('cookie'));
  const ip = clientIp(request.headers.get('x-forwarded-for'));
  const isData = /^\/api\/(recipes|menus|mcp)(\/|$)/.test(pathname);

  const retryAfter = email
    ? rateLimit(`user:${email.toLowerCase()}`, USER_REQUESTS_PER_MINUTE)
    : rateLimit(`all:${ip}`, OVERALL_LIMIT) || (isData ? rateLimit(`data:${ip}`, DATA_LIMIT) : 0);

  if (retryAfter) {
    return withContentSecurityPolicy(rateLimitResponse(retryAfter));
  }

  if (pathname.startsWith('/api/') && request.body) {
    try {
      await assertBodySize(request.clone());
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) return withContentSecurityPolicy(bodyTooLargeResponse(error));
      throw error;
    }
  }

  return nextWithContentSecurityPolicy(request);
}

export const config = {
  matcher: ['/((?!_next/static|robots.txt|favicon.ico).*)'],
};
