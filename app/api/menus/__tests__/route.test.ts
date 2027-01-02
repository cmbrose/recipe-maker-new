import { GET } from '../route';
import { listMenus } from '@/lib/services/menu-service';

jest.mock('@/lib/services/menu-service', () => ({ listMenus: jest.fn(), createMenu: jest.fn() }));
jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn() }));

it('returns menus in the data envelope as an array', async () => {
  const menu = { id: 'a'.repeat(24), name: 'Dinner', recipeIds: [], createdAt: new Date(), updatedAt: new Date() };
  jest.mocked(listMenus).mockResolvedValue([menu]);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ data: [{ id: menu.id, name: menu.name }] });
});
