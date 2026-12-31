import { isEmailAllowed } from '@/lib/services/user-service';
import { getSession, requireAuth } from '@/lib/utils/auth';
import { CreateRecipeSchema, UpdateRecipeSchema, UrlSchema } from '@/lib/utils/validation';
import { createRecipeTool } from '@/lib/mcp/tools/create-recipe';
import { updateRecipeTool } from '@/lib/mcp/tools/update-recipe';
import { assertBodySize, MAX_REQUEST_BODY_BYTES, RequestBodyTooLargeError } from '../body-limit';
import { SCRAPERS, getScraperForUrl } from '@/lib/scrapers';

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/services/user-service', () => ({ isEmailAllowed: jest.fn() }));
jest.mock('@/lib/services/recipe-service', () => ({
  createRecipe: jest.fn(), updateRecipe: jest.fn(), getRecipe: jest.fn(), markRecipeAsViewed: jest.fn(),
}));
const mockAuth: jest.Mock = jest.requireMock('@/auth').auth;

beforeEach(() => {
  jest.resetAllMocks();
});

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
  expect(await getSession()).toBeNull();
  expect(isEmailAllowed).toHaveBeenCalledTimes(3);
});

const recipe = {
  name: 'Soup', ingredients: [{ ingredients: ['water'] }], directions: ['Boil'], sourceKind: 'manual',
};

it.each(['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.com/image'])(
  'rejects unsafe URL scheme %s in all recipe write schemas',
  (url) => {
    expect(UrlSchema.safeParse(url).success).toBe(false);
    for (const field of ['source', 'previewUrl']) {
      expect(CreateRecipeSchema.safeParse({ ...recipe, [field]: url }).success).toBe(false);
      expect(UpdateRecipeSchema.safeParse({ id: '1', [field]: url }).success).toBe(false);
      expect(createRecipeTool.inputSchema.safeParse({ ...recipe, [field]: url }).success).toBe(false);
      expect(updateRecipeTool.inputSchema.safeParse({ id: '1', [field]: url }).success).toBe(false);
    }
  }
);

it.each(['http://example.com/a', 'https://example.com/a'])('accepts web URL %s', (url) => {
  expect(UrlSchema.safeParse(url).success).toBe(true);
  expect(CreateRecipeSchema.safeParse({ ...recipe, source: url, previewUrl: url }).success).toBe(true);
  expect(updateRecipeTool.inputSchema.safeParse({ id: '1', source: url, previewUrl: url }).success).toBe(true);
});

it('refuses an unsafe scraped preview before it can be persisted', async () => {
  const scraper = SCRAPERS[0];
  const mock = jest.spyOn(scraper, 'parser').mockResolvedValue({
    name: 'Soup', ingredients: [], directions: [], previewUrl: 'javascript:alert(1)',
  });
  try {
    await expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.parser('')).rejects.toThrow('HTTP or HTTPS');
  } finally {
    mock.mockRestore();
  }
});

function streamedRequest(chunks: number[]): Request {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size));
      controller.close();
    },
  });
  return new Request('https://example.com/api/recipes', {
    method: 'POST', body, duplex: 'half',
  } as RequestInit & { duplex: 'half' });
}

it('counts streamed bytes even without Content-Length and enforces the exact boundary', async () => {
  await expect(assertBodySize(streamedRequest([MAX_REQUEST_BODY_BYTES - 1, 1]))).resolves.toBeUndefined();
  await expect(assertBodySize(streamedRequest([MAX_REQUEST_BODY_BYTES, 1]))).rejects.toBeInstanceOf(RequestBodyTooLargeError);
  await expect(assertBodySize(new Request('https://example.com', {
    method: 'POST', headers: { 'content-length': String(MAX_REQUEST_BODY_BYTES + 1) }, body: 'x',
  }))).rejects.toBeInstanceOf(RequestBodyTooLargeError);
});
