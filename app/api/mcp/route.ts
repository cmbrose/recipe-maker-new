import { createMcpHandler, hostHeaderValidationResponse, McpServer } from '@modelcontextprotocol/server';
import { createMcpAuthGate, getMcpAuthConfig } from '@/lib/mcp/auth';
import { MCP_TOOLS } from '@/lib/mcp/tools';
import { assertBodySize, bodyTooLargeResponse, RequestBodyTooLargeError } from '@/lib/security/body-limit';
import { rateLimit } from '@/lib/security/rate-limit';

const handler = createMcpHandler(() => {
  const server = new McpServer({ name: 'recipe-maker-server', version: '1.0.0' });
  for (const tool of MCP_TOOLS) {
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: tool.inputSchema,
    }, async (args) => tool.handler(args));
  }
  return server;
});

async function handle(request: Request): Promise<Response> {
  let config;
  try {
    config = getMcpAuthConfig();
  } catch (error) {
    console.error('MCP authentication configuration error:', error);
    return Response.json({ error: 'MCP authentication is not configured' }, { status: 503 });
  }

  const invalidHost = hostHeaderValidationResponse(request, [config.resource.hostname]);
  if (invalidHost) return invalidHost;
  const origin = request.headers.get('origin');
  if (origin && origin !== config.resource.origin) {
    return new Response('Forbidden', { status: 403 });
  }
  const auth = await createMcpAuthGate(config)(request);
  if (auth instanceof Response) {
    if (auth.status === 401 && !/^Bearer\s+\S+$/i.test(request.headers.get('authorization') ?? '')) {
      console.warn('MCP authentication rejected: missing or malformed bearer authorization');
    }
    return auth;
  }
  const email = auth.extra?.email;
  if (typeof email !== 'string' || !email) {
    console.error('MCP authentication did not provide a verified identity');
    return Response.json({ error: 'Authentication unavailable' }, { status: 503 });
  }
  const retryAfter = rateLimit(`mcp-user:${email}`, 120);
  if (retryAfter) {
    return Response.json(
      { error: 'Too Many Requests', message: 'Rate limit exceeded' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }
  try {
    await assertBodySize(request.clone());
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return bodyTooLargeResponse();
    throw error;
  }
  return handler.fetch(request, { authInfo: auth });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
