import { getScraperForUrl, isUrlSupported, SCRAPERS } from '..';
import { fetchHtml } from '../utils';

describe('scraper URL allowlist', () => {
  it('refuses an unsafe scraped preview before it can be persisted', async () => {
    const mock = jest.spyOn(SCRAPERS[0], 'parser').mockResolvedValue({
      name: 'Soup', ingredients: [], directions: [], previewUrl: 'javascript:alert(1)',
    });
    try {
      await expect(getScraperForUrl('https://allrecipes.com/recipe/1')?.parser('')).rejects.toThrow('HTTP or HTTPS');
    } finally {
      mock.mockRestore();
    }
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
