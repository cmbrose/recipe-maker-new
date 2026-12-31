/**
 * The Azure ingress appends the real client address to X-Forwarded-For,
 * so only the last entry can be trusted; earlier ones are client supplied.
 */
export function clientIp(forwardedFor: string | null | undefined): string {
  return forwardedFor?.split(',').pop()?.trim() || 'local';
}

const CRAWLERS =
  /googlebot|google-extended|googleother|bingbot|slurp|duckduckbot|duckassistbot|baiduspider|yandex|applebot|amazonbot|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-web|claude-searchbot|anthropic-ai|ccbot|perplexitybot|bytespider|meta-externalagent|cohere-ai|diffbot|omgili|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|dataforseo|scrapy/i;

export function isCrawler(userAgent: string | null): boolean {
  return !!userAgent && CRAWLERS.test(userAgent);
}
