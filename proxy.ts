// Runs before every request: blocks crawlers and rate limits anonymous clients

import { NextRequest, NextResponse } from 'next/server';
import { clientIp, isCrawler } from '@/lib/security/client';
import { rateLimit } from '@/lib/security/rate-limit';
import { sessionEmail } from '@/lib/security/session';
import { assertBodySize, bodyTooLargeResponse, RequestBodyTooLargeError } from '@/lib/security/body-limit';

// Requests per minute per IP for anonymous clients
const OVERALL_LIMIT = 120;
const DATA_LIMIT = 40;

export async function proxy(request: NextRequest) {
  if (request.headers.has('next-action')) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  if (isCrawler(request.headers.get('user-agent'))) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const email = await sessionEmail(request.headers.get('cookie'));
  const ip = clientIp(request.headers.get('x-forwarded-for'));
  const { pathname } = request.nextUrl;
  const isData = /^\/api\/(recipes|menus|mcp)(\/|$)/.test(pathname);

  const retryAfter = email
    ? rateLimit(`user:${email.toLowerCase()}`, OVERALL_LIMIT)
    : rateLimit(`all:${ip}`, OVERALL_LIMIT) || (isData ? rateLimit(`data:${ip}`, DATA_LIMIT) : 0);

  if (retryAfter) {
    return NextResponse.json(
      { error: 'Too Many Requests', message: 'Rate limit exceeded' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

  if (pathname.startsWith('/api/') && request.body) {
    try {
      await assertBodySize(request.clone());
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) return bodyTooLargeResponse();
      throw error;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|robots.txt|favicon.ico).*)'],
};
