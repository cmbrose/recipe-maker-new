import { createMcpHandler, hostHeaderValidationResponse, McpServer } from '@modelcontextprotocol/server';
import { createMcpAuthGate, getMcpAuthConfig } from '@/lib/mcp/auth';
import { MCP_TOOLS } from '@/lib/mcp/tools';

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
  return handler.fetch(request, { authInfo: auth });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
