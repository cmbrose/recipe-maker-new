// Recipe scraper service
// Handles fetching and parsing recipes from URLs

import { createRecipe, getRecipeByUrl } from './recipe-service';
import { getScraperForUrl, isUrlSupported } from '../scrapers';
import { fetchHtml } from '../scrapers/utils';
import { UnsupportedSiteError, ParsingError, ScraperError } from '@/types/scraper';
import type { Recipe } from '@/types/recipe';
import { CreateRecipeInputSchema } from '@/types/recipe';
import { DuplicateRecipeSourceError } from '@/lib/domain/errors';
import type { RecipeScraperResult } from '@/types/scraper';

/**
 * Create a recipe from a URL by scraping it
 * Throws error if URL is already in database or scraping fails
 */
export async function createRecipeFromUrl(url: string): Promise<Recipe> {
  // Normalize URL
  const normalizedUrl = normalizeUrl(url);

  // Check if recipe already exists
  const existing = await getRecipeByUrl(normalizedUrl);
  if (existing) {
    throw new DuplicateRecipeSourceError(existing.id);
  }

  // Get scraper for this URL
  const scraper = getScraperForUrl(normalizedUrl);
  if (!scraper) {
    throw new UnsupportedSiteError(normalizedUrl);
  }

  let scraped: RecipeScraperResult;
  try {
    const html = await fetchHtml(normalizedUrl, isUrlSupported);
    scraped = await scraper.parser(html);
  } catch (error) {
    if (error instanceof ScraperError) {
      throw error;
    }

    if (error instanceof Error) {
      throw new ParsingError(
        normalizedUrl,
        scraper.name,
        `Scraping failed: ${error.message}`
      );
    }

    throw new ParsingError(normalizedUrl, scraper.name, 'Unknown error occurred');
  }

  const validation = CreateRecipeInputSchema.safeParse({
    name: scraped.name,
    prepTime: scraped.prepTime,
    cookTime: scraped.cookTime,
    totalTime: scraped.totalTime,
    servings: scraped.servings,
    ingredients: scraped.ingredients,
    directions: scraped.directions,
    previewUrl: scraped.previewUrl,
    source: normalizedUrl,
    sourceKind: 'url',
    tags: [],
    notes: [],
  });
  if (!validation.success) {
    const details = validation.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new ParsingError(normalizedUrl, scraper.name, details);
  }

  return createRecipe(validation.data);
}

/**
 * Normalize URL for consistent storage
 */
function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    // Remove trailing slash and hash
    parsed.pathname = parsed.pathname.replace(/\/$/, '');
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return url;
  }
}
