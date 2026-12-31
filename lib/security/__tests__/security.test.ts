import { clientIp, isCrawler } from '../client';
import { rateLimit } from '../rate-limit';
import { redactUrl } from '@/lib/logging/request-logger';

jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }));

describe('rateLimit', () => {
  it('blocks over the limit and resets after the window', () => {
    expect(rateLimit('a', 2, 0)).toBe(0);
    expect(rateLimit('a', 2, 0)).toBe(0);
    expect(rateLimit('a', 2, 30_000)).toBe(30);
    expect(rateLimit('b', 2, 30_000)).toBe(0);
    expect(rateLimit('a', 2, 60_000)).toBe(0);
  });
});

describe('client identification', () => {
  it('trusts only the address appended by the ingress', () => {
    expect(clientIp('1.2.3.4, 5.6.7.8')).toBe('5.6.7.8');
    expect(clientIp(null)).toBe('local');
  });

  it('detects crawlers but not browsers or API clients', () => {
    expect(isCrawler('Mozilla/5.0 (compatible; GPTBot/1.0)')).toBe(true);
    expect(isCrawler('Mozilla/5.0 (iPhone) Safari/604.1')).toBe(false);
    expect(isCrawler('python-httpx/0.27')).toBe(false);
  });
});

describe('redactUrl', () => {
  it('hides credentials in query strings', () => {
    expect(redactUrl('/api/auth/callback/google?code=abc&state=def&x=1')).toBe(
      '/api/auth/callback/google?code=[redacted]&state=[redacted]&x=1'
    );
  });
});
