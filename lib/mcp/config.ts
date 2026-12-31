export interface McpAuthConfig {
  issuer: string;
  resource: URL;
}

export function getMcpAuthConfig(): McpAuthConfig {
  const issuer = process.env.MCP_AUTH_ISSUER;
  const resource = process.env.MCP_RESOURCE_URL;
  if (!issuer || !resource) {
    throw new Error('MCP_AUTH_ISSUER and MCP_RESOURCE_URL must be configured');
  }
  const issuerUrl = new URL(issuer);
  const resourceUrl = new URL(resource);
  if (
    issuerUrl.protocol !== 'https:' ||
    issuerUrl.username || issuerUrl.password || issuerUrl.search || issuerUrl.hash ||
    issuerUrl.pathname !== '/' || issuer !== issuerUrl.href ||
    (resourceUrl.protocol !== 'https:' && !(resourceUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(resourceUrl.hostname))) ||
    resourceUrl.username || resourceUrl.password || resourceUrl.search || resourceUrl.hash ||
    resourceUrl.pathname !== '/api/mcp' || resource !== resourceUrl.href
  ) {
    throw new Error('Invalid MCP issuer or resource URL configuration');
  }
  return { issuer, resource: resourceUrl };
}
