import { isEmailAllowed } from '@/lib/services/user-service';
import { getAllowedSession, requireAuth } from '../auth';

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/services/user-service', () => ({ isEmailAllowed: jest.fn() }));
const mockAuth: jest.Mock = jest.requireMock('@/auth').auth;

beforeEach(() => jest.resetAllMocks());

it('returns a real 401 body when there is no authenticated email', async () => {
  mockAuth.mockResolvedValue(null);
  const response = await requireAuth();
  expect(response?.status).toBe(401);
  expect(await response?.json()).toEqual({
    error: 'Authentication required', message: 'You must be logged in to perform this action',
  });
  expect(isEmailAllowed).not.toHaveBeenCalled();
});

it('rechecks the allowlist for each write and for view timestamp updates', async () => {
  mockAuth.mockResolvedValue({ user: { email: 'person@example.com' }, expires: '' });
  jest.mocked(isEmailAllowed).mockResolvedValueOnce(true).mockResolvedValue(false);
  expect(await requireAuth()).toBeNull();
  expect((await requireAuth())?.status).toBe(403);
  expect(await getAllowedSession()).toBeNull();
  expect(isEmailAllowed).toHaveBeenCalledTimes(3);
});
