import { getScraperForUrl, isUrlSupported } from '..';
import { scrapeAllRecipes } from '../allrecipes';
import { fetchHtml } from '../utils';

jest.mock('../allrecipes', () => ({ scrapeAllRecipes: jest.fn() }));

describe('scraper URL allowlist', () => {
  it('refuses an unsafe scraped preview before it can be persisted', async () => {
    jest.mocked(scrapeAllRecipes).mockResolvedValueOnce({
      name: 'Soup', ingredients: [], directions: [], previewUrl: 'javascript:alert(1)',
    });
    await expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.parser('')).rejects.toThrow('HTTP or HTTPS');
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
    await expect(fetchHtml('https://allrecipes.com/x', isUrlSupported)).rejects.toThrow(
      'Redirect not allowed'
    );
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
