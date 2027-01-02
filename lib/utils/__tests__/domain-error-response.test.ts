import { withErrorHandling } from '../api-response';
import {
  DuplicateRecipeSourceError,
  MenuRecipeNotFoundError,
  RecipeNotFoundError,
} from '@/lib/domain/errors';

it.each([
  [new RecipeNotFoundError('a'.repeat(24)), 404, 'recipe_not_found'],
  [new MenuRecipeNotFoundError('b'.repeat(24)), 404, 'menu_recipe_not_found'],
  [new DuplicateRecipeSourceError('c'.repeat(24)), 409, 'duplicate_recipe_source'],
])('maps %s to a stable REST domain error', async (error, status, code) => {
  const handler = withErrorHandling(async () => {
    throw error;
  });

  const response = await handler();
  const body = await response.json();

  expect(response.status).toBe(status);
  expect(body).toMatchObject({ error: error.title, message: error.message, code });
  expect(body.details).toEqual(error.details);
});
