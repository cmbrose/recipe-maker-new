import { createRecipeFromUrl } from '@/lib/services/recipe-scraper-service';
import { createRecipe, getRecipeByUrl } from '@/lib/services/recipe-service';
import { scrapeAllRecipes } from '@/lib/scrapers/allrecipes';
import { fetchHtml } from '@/lib/scrapers/utils';

jest.mock('@/lib/services/recipe-service', () => ({ createRecipe: jest.fn(), getRecipeByUrl: jest.fn() }));
jest.mock('@/lib/scrapers/allrecipes', () => ({ scrapeAllRecipes: jest.fn() }));
jest.mock('@/lib/scrapers/utils', () => ({ fetchHtml: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getRecipeByUrl).mockResolvedValue(null);
  jest.mocked(fetchHtml).mockResolvedValue('<html></html>');
});

it('rejects invalid scraped preview URLs before creating a recipe', async () => {
  jest.mocked(scrapeAllRecipes).mockResolvedValue({
    name: 'Soup', ingredients: [{ ingredients: ['water'] }], directions: ['Boil'],
    previewUrl: 'javascript:alert(1)',
  });
  await expect(createRecipeFromUrl('https://allrecipes.com/recipe/1')).rejects.toThrow('HTTP or HTTPS');
  expect(createRecipe).not.toHaveBeenCalled();
});

it('persists valid scraped preview URLs', async () => {
  jest.mocked(scrapeAllRecipes).mockResolvedValue({
    name: 'Soup', ingredients: [{ ingredients: ['water'] }], directions: ['Boil'],
    previewUrl: 'https://example.com/image.jpg',
  });
  await createRecipeFromUrl('https://allrecipes.com/recipe/1');
  expect(createRecipe).toHaveBeenCalledWith(expect.objectContaining({
    previewUrl: 'https://example.com/image.jpg', source: 'https://allrecipes.com/recipe/1',
  }));
});
