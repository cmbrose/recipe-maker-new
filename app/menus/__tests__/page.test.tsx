import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MenusPage from '../page';
import { menuKeys } from '@/lib/hooks/useMenus';

jest.mock('@/components/auth/AuthButton', () => ({ AuthButton: () => null }));

it('renders menus returned by the menu list query', () => {
  const client = new QueryClient();
  client.setQueryData(menuKeys.list(), [
    { id: 'a'.repeat(24), name: 'Weeknight', recipeIds: [], createdAt: new Date(), updatedAt: new Date() },
  ]);
  expect(renderToStaticMarkup(
    <QueryClientProvider client={client}><MenusPage /></QueryClientProvider>
  )).toContain('Weeknight');
});
