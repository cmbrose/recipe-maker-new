import { getToken } from 'next-auth/jwt';
import { sessionEmail } from '../session';
import { SESSION_MAX_AGE_SECONDS } from '../session-policy';

jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }));

const originalSecret = process.env.AUTH_SECRET;
beforeEach(() => {
  process.env.AUTH_SECRET = 'test-secret';
  jest.mocked(getToken).mockReset();
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = originalSecret;
  jest.restoreAllMocks();
});

it('only identifies current sessions for rate limiting', async () => {
  const now = 1_800_000_000_000;
  jest.spyOn(Date, 'now').mockReturnValue(now);
  const cookie = 'authjs.session-token=example';
  jest.mocked(getToken).mockResolvedValue({ email: 'person@example.com', signedInAt: now });
  expect(await sessionEmail(cookie)).toBe('person@example.com');
  jest.mocked(getToken).mockResolvedValue({ email: 'person@example.com' });
  expect(await sessionEmail(cookie)).toBeNull();
  jest.mocked(getToken).mockResolvedValue({ email: 'person@example.com', signedInAt: now - SESSION_MAX_AGE_SECONDS * 1000 });
  expect(await sessionEmail(cookie)).toBeNull();
  jest.mocked(getToken).mockResolvedValue({ email: 'person@example.com', signedInAt: now + 1 });
  expect(await sessionEmail(cookie)).toBeNull();
});
