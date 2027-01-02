// Half Baked Harvest recipe scraper
// Uses WPRM (WP Recipe Maker) plugin structure

import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { RecipeScraperResult } from '@/types/scraper';
import { cleanText, getBestImageUrl } from './utils';
import {
  extractWprmDirections,
  extractWprmIngredients,
  extractWprmTime,
} from './wprm';

export async function scrapeHalfBakedHarvest(
  html: string,
): Promise<RecipeScraperResult> {
  const $ = cheerio.load(html);

  // Find the recipe container
  const root = $('.wprm-recipe').first();

  if (!root.length) {
    throw new Error('Recipe container not found');
  }

  // Extract name
  const name = cleanText(root.find('h2.wprm-recipe-name').text());
  if (!name) {
    throw new Error('Recipe name not found');
  }

  // Extract times
  const prepTime = extractWprmTime($, root, 'prep');
  const cookTime = extractWprmTime($, root, 'cook');
  // Extract servings
  const servings = root
    .find('.wprm-recipe-servings-container .wprm-recipe-servings-adjustable-text')
    .text();

  // Extract preview image
  const previewUrl = extractPreviewImage($, root);

  // Extract ingredients (grouped)
  const ingredients = extractWprmIngredients($, root);

  // Extract directions
  const directions = extractWprmDirections($, root, {
    preferDescription: true,
    stripLeadingNumbers: true,
  });

  return {
    name,
    prepTime,
    cookTime,
    servings,
    ingredients,
    directions,
    previewUrl,
  };
}

function extractPreviewImage(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>
): string | undefined {
  const recipeImage = root.find('.wprm-recipe-image-container .wprm-recipe-image img').first();
  if (recipeImage.length) return getBestImageUrl($, recipeImage);

  const articleImage = $('article .entry-content .wp-block-image img').first();
  return articleImage.length ? getBestImageUrl($, articleImage) : undefined;
}
