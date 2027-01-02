import * as cheerio from 'cheerio';
import { extractWprmDirections, extractWprmImage } from '../wprm';

describe('WPRM direction parsing', () => {
  const html = `
    <div class="wprm-recipe">
      <div class="wprm-recipe-instructions-container">
        <div class="wprm-recipe-instruction-group">
          <ol></ol>
          <ul><li>Use the alternate list.</li></ul>
        </div>
      </div>
    </div>
  `;

  it('falls back to the unordered list when the ordered list is empty', () => {
    const $ = cheerio.load(html);
    const root = $('.wprm-recipe');

    expect(extractWprmDirections($, root)).toEqual(['Use the alternate list.']);
  });

  it('preserves first-list-only behavior when requested by a site scraper', () => {
    const $ = cheerio.load(html);
    const root = $('.wprm-recipe');

    expect(extractWprmDirections($, root, { continueOnEmptyList: false })).toEqual([]);
  });

  it('continues to a site-specific image selector when the first image has no URL', () => {
    const $ = cheerio.load(`
      <div class="wprm-recipe">
        <div class="wprm-recipe-image-container">
          <div class="wprm-recipe-image"><img></div>
        </div>
        <div class="wprm-container-float-right">
          <div class="wprm-recipe-image"><img src="https://images.example/alternate.jpg"></div>
        </div>
      </div>
    `);

    expect(
      extractWprmImage($, $('.wprm-recipe'), [
        '.wprm-recipe-image-container .wprm-recipe-image img',
        '.wprm-container-float-right .wprm-recipe-image img',
      ])
    ).toBe('https://images.example/alternate.jpg');
  });
});
