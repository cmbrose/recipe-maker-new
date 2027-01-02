import * as cheerio from 'cheerio';
import { getBestImageUrl } from '../utils';

describe('getBestImageUrl', () => {
  it('prefers a lazy-loaded single image over lower-priority srcset values', () => {
    const $ = cheerio.load(
      '<img data-lazy-src="https://images.example/lazy.jpg" data-srcset="https://images.example/regular.jpg 800w">'
    );

    expect(getBestImageUrl($, $('img'))).toBe('https://images.example/lazy.jpg');
  });

  it('selects the highest-width image from lazy-loaded srcset values', () => {
    const $ = cheerio.load(
      '<img data-lazy-srcset="https://images.example/small.jpg 400w, https://images.example/large.jpg 1000w">'
    );

    expect(getBestImageUrl($, $('img'))).toBe('https://images.example/large.jpg');
  });
});
