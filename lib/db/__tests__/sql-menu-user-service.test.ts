import { ObjectId } from 'mongodb';
import { deleteSqlDocument, insertSqlDocumentIfMissing, listSqlDocuments, mutateSqlDocument } from '../sql-store';
import { addRecipeToMenu, listMenus, removeRecipeFromMenu } from '../../services/sql-menu-service';
import { addAllowedEmail, isEmailAllowed, removeAllowedEmail } from '../../services/sql-user-service';

jest.mock('../sql-store', () => ({
  listSqlDocuments: jest.fn(), getSqlDocument: jest.fn(), insertSqlDocument: jest.fn(),
  deleteSqlDocument: jest.fn(), mutateSqlDocument: jest.fn(), insertSqlDocumentIfMissing: jest.fn(),
}));

const menu = {
  _id: new ObjectId('000000000000000000000001'), name: 'Menu', recipeIds: ['one'],
  createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01'),
};
const user = {
  _id: new ObjectId('000000000000000000000002'), email: 'person@example.test', createdAt: new Date('2026-01-01'),
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(mutateSqlDocument).mockImplementation(async (_collection, _id, mutate) => mutate(menu));
});

it('preserves menu order and avoids duplicates inside the mutation', async () => {
  expect((await addRecipeToMenu(menu._id.toHexString(), 'one')).recipeIds).toEqual(['one']);
  expect((await addRecipeToMenu(menu._id.toHexString(), 'two')).recipeIds).toEqual(['one', 'two']);
  expect((await removeRecipeFromMenu(menu._id.toHexString(), 'one')).recipeIds).toEqual([]);
});

it('sorts menus by creation date', async () => {
  jest.mocked(listSqlDocuments).mockResolvedValue([menu, { ...menu, _id: new ObjectId(), name: 'New', createdAt: new Date('2026-02-01') }]);
  expect((await listMenus()).map(item => item.name)).toEqual(['New', 'Menu']);
});

it('normalizes allowlist lookups, additions and removals', async () => {
  jest.mocked(listSqlDocuments).mockResolvedValue([user]);
  expect(await isEmailAllowed('PERSON@example.test')).toBe(true);
  await addAllowedEmail('NEW@example.test');
  const [collection, added, exists] = jest.mocked(insertSqlDocumentIfMissing).mock.calls[0];
  expect(collection).toBe('AllowedUser');
  expect(added.email).toBe('new@example.test');
  expect(exists(user)).toBe(false);
  await removeAllowedEmail('PERSON@example.test');
  expect(deleteSqlDocument).toHaveBeenCalledWith('AllowedUser', user._id.toHexString());
});

it('fails closed when the SQL allowlist is unavailable', async () => {
  jest.mocked(listSqlDocuments).mockRejectedValue(new Error('unavailable'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(await isEmailAllowed('person@example.test')).toBe(false);
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
