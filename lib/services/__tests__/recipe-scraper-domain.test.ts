import { createRecipeFromUrl } from '../recipe-scraper-service';
import { createRecipe, getRecipeByUrl } from '../recipe-service';
import { fetchHtml } from '@/lib/scrapers/utils';
import { getScraperForUrl } from '@/lib/scrapers';
import { DuplicateRecipeSourceError } from '@/lib/domain/errors';
import { ParsingError } from '@/types/scraper';

jest.mock('../recipe-service', () => ({
  createRecipe: jest.fn(),
  getRecipeByUrl: jest.fn(),
}));
jest.mock('@/lib/scrapers/utils', () => ({ fetchHtml: jest.fn() }));
jest.mock('@/lib/scrapers', () => ({ getScraperForUrl: jest.fn(), isUrlSupported: jest.fn() }));

const url = 'https://example.test/recipe';
const savedRecipe = {
  id: 'a'.repeat(24),
  name: 'Soup',
  ingredients: [{ ingredients: ['water'] }],
  directions: ['Boil'],
  sourceKind: 'url' as const,
  tags: [],
  notes: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};
const scrapedRecipe = {
  name: 'Soup',
  ingredients: [{ ingredients: ['water'] }],
  directions: ['Boil'],
};
const parser = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getRecipeByUrl).mockResolvedValue(null);
  jest.mocked(fetchHtml).mockResolvedValue('<html>');
  parser.mockResolvedValue(scrapedRecipe);
  jest.mocked(getScraperForUrl).mockReturnValue({ domain: 'example.test', name: 'Example', parser });
  jest.mocked(createRecipe).mockResolvedValue(savedRecipe);
});

it('does not classify a recipe persistence failure as a parsing failure', async () => {
  const databaseError = new Error('database unavailable');
  jest.mocked(createRecipe).mockRejectedValue(databaseError);

  await expect(createRecipeFromUrl(url)).rejects.toBe(databaseError);
  expect(createRecipe).toHaveBeenCalledTimes(1);
});

it('reports malformed scraper output as a parsing failure', async () => {
  parser.mockResolvedValue({ ...scrapedRecipe, ingredients: [{ ingredients: [' '] }] });

  await expect(createRecipeFromUrl(url)).rejects.toBeInstanceOf(ParsingError);
  expect(createRecipe).not.toHaveBeenCalled();
});

it('uses a structured duplicate-source error with the existing recipe ID', async () => {
  jest.mocked(getRecipeByUrl).mockResolvedValue(savedRecipe);

  await expect(createRecipeFromUrl(url)).rejects.toEqual(
    expect.objectContaining({
      code: 'duplicate_recipe_source',
      status: 409,
      details: { recipeId: savedRecipe.id },
    } satisfies Partial<DuplicateRecipeSourceError>),
  );
  expect(getScraperForUrl).not.toHaveBeenCalled();
});
