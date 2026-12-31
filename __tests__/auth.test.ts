import NextAuth from 'next-auth';
import { isEmailAllowed } from '@/lib/services/user-service';
import { AuthError } from '@/lib/constants/auth';
import '@/auth';

jest.mock('next-auth', () => ({
  __esModule: true,
  default: jest.fn(() => ({ handlers: {}, auth: jest.fn() })),
}));
jest.mock('next-auth/providers/google', () => ({ __esModule: true, default: jest.fn(() => ({})) }));
jest.mock('@/lib/services/user-service', () => ({ isEmailAllowed: jest.fn() }));

const config = jest.mocked(NextAuth).mock.calls[0][0];
if (typeof config === 'function' || !config.callbacks?.signIn || !config.callbacks.jwt) {
  throw new Error('Expected configured authentication callbacks');
}
const signIn = config.callbacks.signIn;
const jwt = config.callbacks.jwt;

it('requires a verified Google email before checking the allowlist', async () => {
  const args = {
    user: { email: 'person@example.com' },
    account: { provider: 'google' },
    profile: { email: 'person@example.com', email_verified: false },
  } as Parameters<typeof signIn>[0];
  expect(await signIn(args)).toBe(`/auth/error?error=${AuthError.ACCESS_DENIED}`);
  expect(isEmailAllowed).not.toHaveBeenCalled();
  jest.mocked(isEmailAllowed).mockResolvedValue(true);
  expect(await signIn({ ...args, profile: { email: 'person@example.com', email_verified: true } })).toBe(true);
  expect(await signIn({ ...args, profile: { email: 'different@example.com', email_verified: true } }))
    .toBe(`/auth/error?error=${AuthError.ACCESS_DENIED}`);
  jest.mocked(isEmailAllowed).mockResolvedValue(false);
  expect(await signIn({ ...args, profile: { email: 'person@example.com', email_verified: true } }))
    .toBe(`/auth/error?error=${AuthError.ACCESS_DENIED}`);
});

it('expires sessions absolutely after seven days and invalidates older sessions', async () => {
  const now = 1_800_000_000_000;
  jest.spyOn(Date, 'now').mockReturnValue(now);
  try {
    const args = { token: {}, account: { provider: 'google' } } as Parameters<typeof jwt>[0];
    const token = await jwt(args);
    expect(token).toMatchObject({ signedInAt: now });
    expect(await jwt({ ...args, account: null, token: {} })).toBeNull();
    jest.mocked(Date.now).mockReturnValue(now + 7 * 24 * 60 * 60 * 1000);
    expect(await jwt({ ...args, account: null, token: token! })).toBeNull();
  } finally {
    jest.restoreAllMocks();
  }
});
