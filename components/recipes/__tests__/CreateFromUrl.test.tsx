import { renderToStaticMarkup } from 'react-dom/server';
import { CreateFromUrl, importCallbackUrl } from '../CreateFromUrl';
import NewFromUrlPage from '@/app/recipes/new/from-url/page';
import { useSession } from 'next-auth/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));

const mockUseSession = jest.mocked(useSession);
const withClient = (element: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>
);

describe('recipe URL import', () => {
  const recipeUrl = 'https://example.com/recipe?a=1&b=two%20words#step';

  it('preserves the full edited URL in a same-site callback', () => {
    const callback = new URL(importCallbackUrl(recipeUrl), 'https://recipes.example');
    expect(callback.origin).toBe('https://recipes.example');
    expect(callback.pathname).toBe('/recipes/new/from-url');
    expect(callback.searchParams.get('url')).toBe(recipeUrl);
    expect(importCallbackUrl('//evil.example/path')).toMatch(/^\/recipes\/new\/from-url\?url=/);
    expect(importCallbackUrl('')).toBe('/recipes/new/from-url');
  });

  it.each(['unauthenticated', 'loading', 'authenticated'] as const)(
    'shows the prefilled URL without submitting when %s',
    async (status) => {
      mockUseSession.mockReturnValue(
        status === 'authenticated'
          ? { data: { user: { id: 'test-user' }, expires: '2099-01-01T00:00:00.000Z' }, status, update: jest.fn() }
          : { data: null, status, update: jest.fn() }
      );
      const fetchSpy = jest.spyOn(global, 'fetch');
      try {
        const page = await NewFromUrlPage({ searchParams: Promise.resolve({ url: recipeUrl }) });
        const html = renderToStaticMarkup(withClient(page));
        expect(html).toContain('value="https://example.com/recipe?a=1&amp;b=two%20words#step"');
        expect(fetchSpy).not.toHaveBeenCalled();
        if (status === 'unauthenticated') {
          expect(html).toContain('Sign in to import');
          expect(html).not.toContain('type="submit"');
        } else if (status === 'loading') {
          expect(html).toContain('Checking sign-in...');
          expect(html).toMatch(/type="submit"[^>]*disabled/);
        } else {
          expect(html).toContain('Import Recipe');
          expect(html).toContain('type="submit"');
        }
      } finally {
        fetchSpy.mockRestore();
      }
    }
  );

  it('does not use ambiguous repeated URL parameters', async () => {
    mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated', update: jest.fn() });
    const page = await NewFromUrlPage({ searchParams: Promise.resolve({ url: ['one', 'two'] }) });
    expect(renderToStaticMarkup(withClient(page))).toContain('value=""');
  });

  it('allows an empty form without a URL parameter', () => {
    mockUseSession.mockReturnValue({ data: null, status: 'unauthenticated', update: jest.fn() });
    expect(renderToStaticMarkup(withClient(<CreateFromUrl />))).toContain('value=""');
  });
});
