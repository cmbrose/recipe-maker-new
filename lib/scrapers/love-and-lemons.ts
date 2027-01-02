// Love and Lemons recipe scraper
// Handles two different recipe formats (Type1: WPRM plugin, Type2: EasyRecipe plugin)

import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { RecipeScraperResult } from '@/types/scraper';
import {
  cleanText,
  createDirections,
} from './utils';
import type { IngredientGroup } from '@/types/recipe';
import {
  extractWprmDirections,
  extractWprmImage,
  extractWprmIngredients,
  extractWprmTime,
} from './wprm';

export async function scrapeLoveAndLemons(
  html: string,
): Promise<RecipeScraperResult> {
  const $ = cheerio.load(html);

  // Try Type1 first (WPRM - more common in recent recipes)
  const type1Root = $('.wprm-recipe').first();
  if (type1Root.length) {
    return scrapeType1($, type1Root);
  }

  // Try Type2 (EasyRecipe - older recipes)
  const type2Root = $('.easyrecipe').first();
  if (type2Root.length) {
    return scrapeType2($, type2Root);
  }

  throw new Error('Recipe container not found');
}

/**
 * Type1: WPRM plugin format (newer recipes)
 */
function scrapeType1(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
): RecipeScraperResult {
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
  const servings = root.find('.wprm-recipe-servings-container .wprm-recipe-servings').text();

  // Extract preview image
  const previewUrl = extractWprmImage($, root);

  // Extract ingredients (grouped)
  const ingredients = extractWprmIngredients($, root, {
    preferDescription: true,
    stripLeadingNumbers: true,
  });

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

/**
 * Type2: EasyRecipe plugin format (older recipes)
 */
function scrapeType2(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
): RecipeScraperResult {
  // Extract name
  const name = cleanText(root.find('h2.ERSName').text());
  if (!name) {
    throw new Error('Recipe name not found');
  }

  // Extract times
  const prepTime = root.find('.ERSTimes time[itemprop="prepTime"]').text();
  const cookTime = root.find('.ERSTimes time[itemprop="cookTime"]').text();
  const totalTime = root.find('.ERSTimes time[itemprop="totalTime"]').text();

  // Extract servings
  const servings = root.find('.ERSServes span').text();

  // Extract preview image
  const previewUrl = root.find('img[itemprop="image"]').attr('src');

  // Extract ingredients (grouped)
  const ingredients = extractIngredientsType2($, root);

  // Extract directions
  const directions = extractDirectionsType2($, root);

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

/**
 * Extract ingredients for Type2 (EasyRecipe format)
 */
function extractIngredientsType2(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>
): Array<IngredientGroup> {
  const groups: Array<IngredientGroup> = [];
  let currentGroupName: string | undefined;

  const ingredientsBody = root.find('.ERSIngredients').first();

  ingredientsBody.children().each((_, elem) => {
    const $elem = $(elem);

    if (elem.tagName === 'div' && $elem.hasClass('ERSSectionHead')) {
      // This is a group header
      currentGroupName = cleanText($elem.text());
    } else if (elem.tagName === 'ul') {
      // This is a list of ingredients
      const items: string[] = [];
      $elem.find('li').each((_, li) => {
        const text = cleanText($(li).text());
        if (text) {
          items.push(text.charAt(0).toUpperCase() + text.slice(1));
        }
      });

      if (items.length > 0) {
        groups.push({
          name: currentGroupName,
          ingredients: items,
        });
      }

      currentGroupName = undefined;
    }
  });

  return groups.length > 0 ? groups : [{ ingredients: [] }];
}

/**
 * Extract directions for Type2 (EasyRecipe format)
 */
function extractDirectionsType2(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>
): string[] {
  const steps: string[] = [];

  const list = root.find('.ERSInstructions ol').first();

  if (list.length) {
    list.find('li').each((_, li) => {
      const $li = $(li);
      let text = cleanText($li.text());

      // Remove any leading numbers (e.g., "1. ", "2. ")
      text = text.replace(/^\d+\.\s*/, '');

      if (text) {
        steps.push(text);
      }
    });
  }

  return createDirections(steps);
}
