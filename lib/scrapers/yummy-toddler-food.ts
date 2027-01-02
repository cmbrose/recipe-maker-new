// Yummy Toddler Food recipe scraper
// Uses WPRM (WP Recipe Maker) plugin structure

import * as cheerio from 'cheerio';
import type { RecipeScraperResult } from '@/types/scraper';
import { cleanText } from './utils';
import {
  extractWprmDirections,
  extractWprmImage,
  extractWprmIngredients,
  extractWprmTime,
} from './wprm';

export async function scrapeYummyToddlerFood(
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
  const totalTime = extractWprmTime($, root, 'total');

  // Extract servings
  const servings = root
    .find('.wprm-recipe-servings-container .wprm-recipe-servings')
    .text();

  // Extract preview image
  const previewUrl = extractWprmImage($, root);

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
    totalTime,
    servings,
    ingredients,
    directions,
    previewUrl,
  };
}
