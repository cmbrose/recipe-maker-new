import { getScraperForUrl, getSupportedDomains, isUrlSupported } from '..';
import { scrapeAllRecipes } from '../allrecipes';
import { fetchHtml } from '../utils';

jest.mock('../allrecipes', () => ({ scrapeAllRecipes: jest.fn() }));

describe('scraper URL allowlist', () => {
  it('keeps the UI-supported domains aligned with the scraper registry', () => {
    expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.domain).toBe('allrecipes.com');
    expect(getScraperForUrl('https://budgetbytes.com/recipe/1')?.domain).toBe('budgetbytes.com');
    expect(getSupportedDomains()).toEqual([
      'allrecipes.com',
      'budgetbytes.com',
      'skinnytaste.com',
      'halfbakedharvest.com',
      'loveandlemons.com',
      'sallysbakingaddiction.com',
      'kingarthurbaking.com',
      'minimalistbaker.com',
      'yummytoddlerfood.com',
    ]);
  });

  it('refuses an unsafe scraped preview before it can be persisted', async () => {
    jest.mocked(scrapeAllRecipes).mockResolvedValueOnce({
      name: 'Soup', ingredients: [], directions: [], previewUrl: 'javascript:alert(1)',
    });
    await expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.parser('')).rejects.toThrow('HTTP or HTTPS');
  });

  it('rejects a recipe result with only empty ingredient strings', async () => {
    jest.mocked(scrapeAllRecipes).mockResolvedValueOnce({
      name: 'Soup',
      ingredients: [{ ingredients: ['  '] }],
      directions: ['Boil'],
    });

    await expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.parser('')).rejects.toThrow(
      'no meaningful ingredients'
    );
  });

  it('rejects a recipe result with only empty direction strings', async () => {
    jest.mocked(scrapeAllRecipes).mockResolvedValueOnce({
      name: 'Soup',
      ingredients: [{ ingredients: ['water'] }],
      directions: ['  '],
    });

    await expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.parser('')).rejects.toThrow(
      'no meaningful directions'
    );
  });
  it('accepts supported domains and their subdomains', () => {
    expect(getScraperForUrl('https://allrecipes.com/recipe/1')).not.toBeNull();
    expect(getScraperForUrl('https://www.allrecipes.com/recipe/1')).not.toBeNull();
  });

  it.each([
    'https://allrecipes.com.evil.example/x',
    'https://evilallrecipes.com/x',
    'file://allrecipes.com/etc/passwd',
  ])('rejects %s', (url) => {
    expect(getScraperForUrl(url)).toBeNull();
  });

  it('refuses redirects to other hosts', async () => {
    const spy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } })
    );
    await expect(fetchHtml('https://allrecipes.com/x', isUrlSupported)).rejects.toMatchObject({
      name: 'FetchError',
      message: expect.stringContaining('Redirect not allowed'),
    });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('distinguishes network failures from parsing failures', async () => {
    const spy = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));

    await expect(fetchHtml('https://allrecipes.com/x', isUrlSupported)).rejects.toMatchObject({
      name: 'FetchError',
      message: 'Failed to fetch recipe page: offline',
    });

    spy.mockRestore();
  });
});
