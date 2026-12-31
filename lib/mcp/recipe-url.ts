import { getMcpAuthConfig } from './config';

export function recipeBrowserUrlBuilder(): (id: string) => string {
  const origin = getMcpAuthConfig().resource.origin;
  return (id) => new URL(`/recipes/${encodeURIComponent(id)}`, origin).href;
}
