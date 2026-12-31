import { POST } from '../route';
import { requireAuth } from '@/lib/utils/auth';
import { createRecipeFromUrl } from '@/lib/services/recipe-scraper-service';
import { NextRequest, NextResponse } from 'next/server';

jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/services/recipe-scraper-service', () => ({ createRecipeFromUrl: jest.fn() }));

beforeEach(() => jest.resetAllMocks());

it('rejects unauthenticated imports before reading or scraping the URL', async () => {
  jest.mocked(requireAuth).mockResolvedValue(
    NextResponse.json(NextResponse.json({ error: 'Unauthorized' }), { status: 401 })
  );
  const request = new NextRequest('https://recipes.example/api/recipes/from-url', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://allrecipes.com/recipe/1' }),
  });

  const response = await POST(request);
  expect(response.status).toBe(401);
  expect(request.bodyUsed).toBe(false);
  expect(createRecipeFromUrl).not.toHaveBeenCalled();
});

it('rejects non-http import URLs before invoking the scraper', async () => {
  jest.mocked(requireAuth).mockResolvedValue(null);
  const response = await POST(new NextRequest('https://example.com/api/recipes/from-url', {
    method: 'POST', body: JSON.stringify({ url: 'file://allrecipes.com/a' }),
  }));
  expect(response.status).toBe(400);
  expect(createRecipeFromUrl).not.toHaveBeenCalled();
});
