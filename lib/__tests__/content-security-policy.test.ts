import { NextRequest, NextResponse } from 'next/server';
import { contentSecurityPolicy, nextWithContentSecurityPolicy, withContentSecurityPolicy } from '@/lib/content-security-policy';

describe('content security policy', () => {
  it('uses a fresh nonce and forwards the same policy to Next.js', () => {
    const request = new NextRequest('https://recipes.example/', {
      headers: { 'Content-Security-Policy': "script-src 'unsafe-inline'", cookie: 'session=test' },
    });
    const first = nextWithContentSecurityPolicy(request);
    const second = nextWithContentSecurityPolicy(request);
    const policy = first.headers.get('Content-Security-Policy');
    expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/]+={0,2}'/);
    expect(policy).not.toEqual(second.headers.get('Content-Security-Policy'));
    expect(first.headers.get('x-middleware-request-content-security-policy')).toBe(policy);
    expect(first.headers.get('x-middleware-request-cookie')).toBe('session=test');
    expect(first.headers.get('Cache-Control')).toBe('private, no-store');
    expect(policy?.match(/script-src[^;]*/)?.[0]).not.toContain("'unsafe-inline'");
  });

  it('sets policy and preserves the status and headers of rejected responses', () => {
    const response = withContentSecurityPolicy(new NextResponse('Forbidden', {
      status: 403, headers: { 'Retry-After': '60' },
    }));
    expect(response.status).toBe(403);
    expect(response.headers.get('Retry-After')).toBe('60');
    expect(response.headers.get('Content-Security-Policy')).toContain("script-src 'self' 'nonce-");
  });

  it('limits production connections to self and the configured API origin', () => {
    const policy = contentSecurityPolicy('test', false, 'https://api.example:8443/path');
    expect(policy).toContain("connect-src 'self' https://api.example:8443;");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(contentSecurityPolicy('test', false, '/backend')).toContain("connect-src 'self';");
    expect(contentSecurityPolicy('test', true)).toContain("connect-src 'self' ws: wss:;");
    expect(contentSecurityPolicy('test', true)).toContain("'unsafe-eval'");
  });

  it.each(['//evil.example', 'https://user:pass@example.com', 'javascript:alert(1)'])(
    'rejects invalid API URL %s',
    (url) => {
      expect(() => contentSecurityPolicy('test', false, url)).toThrow();
    },
  );
});
