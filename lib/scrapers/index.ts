// Recipe scraper registry
// Maps domains to their respective scrapers

import type { ScraperConfig } from '@/types/scraper';
import { scrapeAllRecipes } from './allrecipes';
import { scrapeBudgetBytes } from './budget-bytes';
import { scrapeSkinnyTaste } from './skinny-taste';
import { scrapeHalfBakedHarvest } from './half-baked-harvest';
import { scrapeLoveAndLemons } from './love-and-lemons';
import { scrapeSallysBakingAddiction } from './sallys-baking-addiction';
import { scrapeKingArthur } from './king-arthur';
import { scrapeMinimalistBaker } from './minimalist-baker';
import { scrapeYummyToddlerFood } from './yummy-toddler-food';
import { HttpUrlSchema } from '@/lib/utils/validation';
import { SUPPORTED_RECIPE_SITES, type SupportedRecipeDomain } from './supported-sites';

function validateScraperResult(scraper: ScraperConfig): ScraperConfig {
  return {
    ...scraper,
    async parser(html) {
      const result = await scraper.parser(html);

      if (result.previewUrl && !HttpUrlSchema.safeParse(result.previewUrl).success) {
        throw new Error('Scraped preview URL must use HTTP or HTTPS');
      }

      if (!result.name.trim()) {
        throw new Error('Scraped recipe name is empty');
      }

      if (!result.ingredients.some((group) => group.ingredients.some((item) => item.trim()))) {
        throw new Error('Scraped recipe has no meaningful ingredients');
      }

      if (!result.directions.some((step) => step.trim())) {
        throw new Error('Scraped recipe has no meaningful directions');
      }

      return result;
    },
  };
}

const scraperParsers = {
  'allrecipes.com': scrapeAllRecipes,
  'budgetbytes.com': scrapeBudgetBytes,
  'skinnytaste.com': scrapeSkinnyTaste,
  'halfbakedharvest.com': scrapeHalfBakedHarvest,
  'loveandlemons.com': scrapeLoveAndLemons,
  'sallysbakingaddiction.com': scrapeSallysBakingAddiction,
  'kingarthurbaking.com': scrapeKingArthur,
  'minimalistbaker.com': scrapeMinimalistBaker,
  'yummytoddlerfood.com': scrapeYummyToddlerFood,
} satisfies Record<SupportedRecipeDomain, ScraperConfig['parser']>;

/**
 * Registry of all supported recipe scrapers
 */
export const SCRAPERS: ScraperConfig[] = SUPPORTED_RECIPE_SITES
  .map((site) => ({
    ...site,
    parser: scraperParsers[site.domain],
  }))
  .map(validateScraperResult);

/**
 * Get scraper for a given URL
 */
export function getScraperForUrl(url: string): ScraperConfig | null {
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return null;
    const { hostname } = parsedUrl;

    return SCRAPERS.find(
      ({ domain }) => hostname === domain || hostname.endsWith(`.${domain}`)
    ) || null;
  } catch {
    return null;
  }
}

/**
 * Check if a URL is supported
 */
export function isUrlSupported(url: string): boolean {
  return getScraperForUrl(url) !== null;
}

/**
 * Get list of supported domains
 */
export function getSupportedDomains(): string[] {
  return SUPPORTED_RECIPE_SITES.map(({ domain }) => domain);
}
