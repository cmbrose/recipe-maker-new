import { renderToStaticMarkup } from 'react-dom/server';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { MainNav } from '../MainNav';

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }));
jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}));

describe('MainNav', () => {
  beforeEach(() => {
    jest.mocked(useSession).mockReturnValue({
      data: null,
      status: 'unauthenticated',
      update: jest.fn(),
    });
  });

  it.each([
    ['/', '/', 'Home'],
    ['/recipes/123/edit', '/recipes', 'Recipes'],
    ['/menus/new', '/menus', 'Menus'],
  ])('marks %s as the current destination in both layouts', (pathname, href, label) => {
    jest.mocked(usePathname).mockReturnValue(pathname);
    const html = renderToStaticMarkup(<MainNav />);
    expect(html).not.toContain('href="/tags"');
    const currentLinks = html.match(new RegExp(`<a\\b(?=[^>]*href="${href}")(?=[^>]*aria-current="page")[^>]*>`, 'g'));

    expect(currentLinks).toHaveLength(2);
    expect(html).toContain(label);
    expect(html).toContain('Sign In');
  });

  it('keeps mobile navigation available while signed in or loading', () => {
    jest.mocked(usePathname).mockReturnValue('/recipes');
    for (const session of [
      { data: null, status: 'loading' as const, update: jest.fn() },
      { data: { user: { id: 'cook', name: 'Cook' }, expires: '2099-01-01' }, status: 'authenticated' as const, update: jest.fn() },
    ]) {
      jest.mocked(useSession).mockReturnValue(session);
      const html = renderToStaticMarkup(<MainNav />);
      expect(html.match(/aria-current="page"/g)).toHaveLength(2);
      expect(html).toContain('sm:hidden');
    }
  });
});
