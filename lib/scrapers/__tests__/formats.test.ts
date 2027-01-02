import { scrapeBudgetBytes } from '../budget-bytes';
import { scrapeHalfBakedHarvest } from '../half-baked-harvest';
import { scrapeKingArthur } from '../king-arthur';
import { scrapeLoveAndLemons } from '../love-and-lemons';
import { scrapeMinimalistBaker } from '../minimalist-baker';
import { scrapeSallysBakingAddiction } from '../sallys-baking-addiction';
import { scrapeSkinnyTaste } from '../skinny-taste';
import { scrapeYummyToddlerFood } from '../yummy-toddler-food';
import { loadTestHtml } from './test-utils';

const wprmExpected = {
  name: 'Roasted Tomato Soup',
  ingredients: ['1 cup tomatoes', '2 cups vegetable broth'],
  directions: ['Stir the tomatoes and broth together.', 'Simmer until tender.'],
};

describe('supported recipe formats', () => {
  it.each([
    ['Budget Bytes', scrapeBudgetBytes, 'common.html'],
    ['Half Baked Harvest', scrapeHalfBakedHarvest, 'common.html'],
    ['Love and Lemons', scrapeLoveAndLemons, 'common.html'],
    ['Minimalist Baker', scrapeMinimalistBaker, 'common.html'],
    ['Yummy Toddler Food', scrapeYummyToddlerFood, 'common.html'],
  ] as const)('parses the shared WPRM format for %s', async (_site, scrape, fixture) => {
    const result = await scrape(loadTestHtml('wprm', fixture));

    expect(result.name).toBe(wprmExpected.name);
    expect(result.prepTime).toBe('15 min');
    expect(result.cookTime).toBe('30 min');
    expect(result.servings).toBe('4 servings');
    expect(result.ingredients).toEqual([{ name: 'Soup', ingredients: wprmExpected.ingredients }]);
    expect(result.directions).toEqual(wprmExpected.directions);
    expect(result.previewUrl).toBe('https://images.example/soup-1200.jpg');
  });

  it('uses the Half Baked Harvest article image when the recipe card has none', async () => {
    const result = await scrapeHalfBakedHarvest(
      loadTestHtml('half-baked-harvest', 'article-image-fallback.html')
    );

    expect(result.previewUrl).toBe('https://images.example/baked-pears.jpg');
  });

  it('parses Skinny Taste WPRM time and serving fields', async () => {
    const result = await scrapeSkinnyTaste(loadTestHtml('wprm', 'skinny-taste.html'));

    expect(result).toMatchObject({
      name: wprmExpected.name,
      prepTime: '15 min',
      cookTime: '30 min',
      servings: '4 servings',
      ingredients: [{ name: 'Soup', ingredients: ['1 cup tomatoes'] }],
      directions: ['Stir the soup.'],
    });
  });

  it('preserves Skinny Taste legacy recipe parsing', async () => {
    const result = await scrapeSkinnyTaste(loadTestHtml('skinny-taste', 'legacy.html'));

    expect(result).toMatchObject({
      name: 'Apple Oat Bake',
      totalTime: '45 minutes',
      servings: '6 servings',
      ingredients: [{ ingredients: ['2 apples', '1 cup oats'] }],
      directions: ['Slice the apples.', 'Bake with oats.'],
    });
  });

  it('parses Love and Lemons EasyRecipe format', async () => {
    const result = await scrapeLoveAndLemons(loadTestHtml('love-and-lemons', 'easyrecipe.html'));

    expect(result).toMatchObject({
      name: 'Lemon Rice',
      prepTime: '10 minutes',
      cookTime: '20 minutes',
      totalTime: '30 minutes',
      servings: '4',
      ingredients: [{ name: 'For the rice', ingredients: ['1 cup rice', '1 lemon'] }],
      directions: ['Rinse the rice.', 'Cook with lemon.'],
      previewUrl: 'https://images.example/lemon-rice.jpg',
    });
  });

  it('parses Sally’s Baking Addiction Tasty Recipes format', async () => {
    const result = await scrapeSallysBakingAddiction(
      loadTestHtml('sallys-baking-addiction', 'tasty.html')
    );

    expect(result).toMatchObject({
      name: 'Vanilla Shortbread',
      prepTime: '10 minutes',
      cookTime: '18 minutes',
      servings: '16 cookies',
      ingredients: [{ name: 'Cookie dough', ingredients: ['1 cup butter', '2 cups flour'] }],
      directions: ['Mix the butter and flour.', 'Bake until golden.'],
      previewUrl: 'https://images.example/shortbread-large.jpg',
    });
  });

  it('parses King Arthur custom format and resolves relative image URLs', async () => {
    const result = await scrapeKingArthur(loadTestHtml('king-arthur', 'custom.html'));

    expect(result).toMatchObject({
      name: 'Seeded Bread',
      prepTime: '20 minutes',
      cookTime: '35 minutes',
      totalTime: '55 minutes',
      servings: '1 loaf',
      ingredients: [{ name: 'Dough', ingredients: ['3 cups flour', '1 tablespoon seeds'] }],
      directions: ['Mix the dough.', 'Bake until browned.'],
      previewUrl: 'https://www.kingarthurbaking.com/bread-large.jpg',
    });
  });
});
