import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

function apiOrigin(apiUrl: string | undefined): string | undefined {
  if (!apiUrl || (apiUrl.startsWith('/') && !apiUrl.startsWith('//'))) return;

  const url = new URL(apiUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('NEXT_PUBLIC_API_URL must be a relative path or an HTTP(S) URL without credentials');
  }
  return url.origin;
}

export function contentSecurityPolicy(nonce: string, development: boolean, apiUrl?: string): string {
  const origin = apiOrigin(apiUrl);
  const scripts = ["'self'", `'nonce-${nonce}'`, ...(development ? ["'unsafe-eval'"] : [])];
  const connections = ["'self'", ...(origin ? [origin] : []), ...(development ? ['ws:', 'wss:'] : [])];

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    `script-src ${scripts.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    `connect-src ${connections.join(' ')}`,
    "frame-src 'self' https:",
    "form-action 'self' https:",
  ].join('; ');
}

function newPolicy(): string {
  const nonce = randomBytes(16).toString('base64');
  return contentSecurityPolicy(nonce, process.env.NODE_ENV === 'development', process.env.NEXT_PUBLIC_API_URL);
}

function setResponsePolicy(response: NextResponse, policy: string): NextResponse {
  response.headers.set('Content-Security-Policy', policy);
  if (response.headers.get('Cache-Control') !== 'no-store') {
    response.headers.set('Cache-Control', 'private, no-store');
  }
  return response;
}

export function withContentSecurityPolicy(response: NextResponse): NextResponse {
  return setResponsePolicy(response, newPolicy());
}

export function nextWithContentSecurityPolicy(request: NextRequest): NextResponse {
  const policy = newPolicy();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  return setResponsePolicy(response, policy);
}
