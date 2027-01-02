import type * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { IngredientGroup } from '@/types/recipe';
import { cleanText, createDirections, getBestImageUrl } from './utils';

type WprmTimeType = 'prep' | 'cook' | 'total';

interface WprmIngredientOptions {
  preferDescription?: boolean;
  stripLeadingNumbers?: boolean;
}

interface WprmDirectionOptions {
  preferDescription?: boolean;
  stripLeadingNumbers?: boolean;
  continueOnEmptyList?: boolean;
}

export function extractWprmTime(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
  type: WprmTimeType
): string {
  const container = root.find(
    `.wprm-recipe-times-container .wprm-recipe-${type}-time-container`
  );
  const timeSpans = container.find(`.wprm-recipe-${type}_time`);
  const texts: string[] = [];

  timeSpans.each((_, elem) => {
    texts.push($(elem).text());
  });

  return texts.join(' ').trim();
}

export function extractWprmImage(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
  selectors = ['.wprm-recipe-image img']
): string | undefined {
  for (const selector of selectors) {
    const img = root.find(selector).first();
    if (img.length) {
      const imageUrl = getBestImageUrl($, img);
      if (imageUrl) return imageUrl;
    }
  }

  return undefined;
}

export function extractWprmIngredients(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
  options: WprmIngredientOptions = {}
): IngredientGroup[] {
  const groups: IngredientGroup[] = [];
  const groupElems = root.find(
    '.wprm-recipe-ingredients-container .wprm-recipe-ingredient-group'
  );

  groupElems.each((_, groupElem) => {
    const $group = $(groupElem);
    const groupName = cleanText($group.find('h4').first().text());
    const items: string[] = [];
    const ingredientList = $group.find('ul').first();

    ingredientList.find('li').each((_, li) => {
      const $li = $(li);
      let ingredient = options.preferDescription
        ? cleanText($li.find('div').first().text())
        : '';

      if (!ingredient) {
        const amount = cleanText($li.find('.wprm-recipe-ingredient-amount').text());
        const unit = cleanText($li.find('.wprm-recipe-ingredient-unit').text());
        const name = cleanText($li.find('.wprm-recipe-ingredient-name').text());
        ingredient = `${amount} ${unit} ${name}`.trim();
      }

      if (options.stripLeadingNumbers) {
        ingredient = ingredient.replace(/^\d+\.\s*/, '');
      }

      if (ingredient) {
        items.push(ingredient.charAt(0).toUpperCase() + ingredient.slice(1));
      }
    });

    if (items.length > 0) {
      groups.push({
        name: groupName || undefined,
        ingredients: items,
      });
    }
  });

  return groups.length > 0 ? groups : [{ ingredients: [] }];
}

export function extractWprmDirections(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>,
  options: WprmDirectionOptions = {}
): string[] {
  const steps: string[] = [];
  const listSelectors = [
    '.wprm-recipe-instructions-container .wprm-recipe-instruction-group ol',
    '.wprm-recipe-instructions-container .wprm-recipe-instruction-group ul',
  ];

  for (const selector of listSelectors) {
    const list = root.find(selector).first();
    if (!list.length) continue;

    list.find('li').each((_, li) => {
      const $li = $(li);
      let text = options.preferDescription
        ? cleanText($li.find('div').first().text())
        : '';

      if (!text) {
        text = cleanText($li.text());
      }

      if (options.stripLeadingNumbers) {
        text = text.replace(/^\d+\.\s*/, '');
      }

      if (text) steps.push(text);
    });

    if (options.continueOnEmptyList === false || steps.length > 0) break;
  }

  return createDirections(steps);
}
