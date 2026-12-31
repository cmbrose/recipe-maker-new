import { getMcpAuthConfig, MCP_SCOPE } from '@/lib/mcp/auth';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    const config = getMcpAuthConfig();
    return Response.json({
      resource: config.resource.href,
      authorization_servers: [config.issuer],
      scopes_supported: [MCP_SCOPE],
      bearer_methods_supported: ['header'],
    }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  } catch (error) {
    console.error('MCP discovery configuration error:', error);
    return Response.json({ error: 'MCP authentication is not configured' }, { status: 503 });
  }
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    },
  });
}
