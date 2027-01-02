import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { jwtVerify } from 'jose';
import { POST } from '@/app/api/mcp/route';
import { GET as metadata } from '@/app/.well-known/oauth-protected-resource/api/mcp/route';
import { IDENTITY_CLAIM } from '../auth';
import { isEmailAllowed } from '@/lib/services/user-service';
import { createRecipe, getRecipe, markRecipeAsViewed, updateRecipe } from '@/lib/services/recipe-service';
import { getTagNames, removeTag } from '@/lib/services/tag-service';
import type { Recipe } from '@/types/recipe';
import { rateLimit } from '@/lib/security/rate-limit';
import { MAX_REQUEST_BODY_BYTES } from '@/lib/security/body-limit';

jest.mock('jose', () => {
  class JOSEError extends Error {}
  return {
    createRemoteJWKSet: jest.fn(() => 'keys'),
    jwtVerify: jest.fn(),
    errors: { JOSEError, JWKSTimeout: class JWKSTimeout extends JOSEError {} },
  };
});
jest.mock('@/lib/services/user-service', () => ({ isEmailAllowed: jest.fn() }));
jest.mock('@/lib/services/tag-service', () => ({ getTagNames: jest.fn(), removeTag: jest.fn() }));
jest.mock('@/lib/security/rate-limit', () => ({ rateLimit: jest.fn(() => 0), USER_REQUESTS_PER_MINUTE: 120 }));
jest.mock('@/lib/services/recipe-service', () => ({
  listRecipes: jest.fn(),
  getRecipe: jest.fn(),
  createRecipe: jest.fn(),
  markRecipeAsViewed: jest.fn(),
  updateRecipe: jest.fn(),
}));

const issuer = 'https://issuer.example.com/';
const resource = 'https://recipes.example.com/api/mcp';
const jwt = jest.mocked(jwtVerify);
const allowed = jest.mocked(isEmailAllowed);
const payload = {
  iss: issuer, aud: resource, sub: 'google-oauth2|123',
  exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000),
  client_id: 'any-compatible-client', jti: 'unique-token', scope: 'mcp:access',
  [IDENTITY_CLAIM]: { email: 'person@example.com', email_verified: true, provider: 'google-oauth2' },
};

function request(authorization?: string, origin?: string) {
  return new Request(resource, {
    method: 'POST',
    headers: {
      host: 'recipes.example.com',
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(authorization ? { authorization } : {}),
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
}

beforeEach(() => {
  process.env.MCP_AUTH_ISSUER = issuer;
  process.env.MCP_RESOURCE_URL = resource;
  jest.clearAllMocks();
  allowed.mockResolvedValue(true);
  jwt.mockResolvedValue({ payload, protectedHeader: { alg: 'RS256', typ: 'at+jwt' } });
  jest.mocked(rateLimit).mockReturnValue(0);
});

it('limits verified MCP users by identity and rejects oversized streamed bodies', async () => {
  jest.mocked(rateLimit).mockReturnValueOnce(30);
  const blocked = await POST(request('Bearer example'));
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get('retry-after')).toBe('30');
  expect(rateLimit).toHaveBeenCalledWith('mcp-user:person@example.com', 120);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(MAX_REQUEST_BODY_BYTES));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const oversized = await POST(new Request(resource, {
    method: 'POST',
    headers: { host: 'recipes.example.com', authorization: 'Bearer example' },
    body, duplex: 'half',
  } as RequestInit & { duplex: 'half' }));
  expect(oversized.status).toBe(413);
  expect(createRecipe).not.toHaveBeenCalled();
});

afterAll(() => {
  delete process.env.MCP_AUTH_ISSUER;
  delete process.env.MCP_RESOURCE_URL;
});

it('publishes the canonical protected resource and challenges unauthenticated requests', async () => {
  const response = await metadata();
  expect(await response.json()).toMatchObject({
    resource, authorization_servers: [issuer], scopes_supported: ['mcp:access'],
  });
  const denied = await POST(request());
  expect(denied.status).toBe(401);
  expect(denied.headers.get('www-authenticate')).toContain(
    'https://recipes.example.com/.well-known/oauth-protected-resource/api/mcp',
  );
  expect(createRecipe).not.toHaveBeenCalled();
});

it('fails closed without configuration and rejects untrusted origins', async () => {
  expect((await POST(request('Bearer token', 'https://evil.example.com'))).status).toBe(403);
  delete process.env.MCP_AUTH_ISSUER;
  expect((await POST(request('Bearer token'))).status).toBe(503);
  expect((await metadata()).status).toBe(503);
});

it('uses strict JWT verification and checks allowlist on each request', async () => {
  expect((await POST(request('Bearer token'))).status).toBe(200);
  expect(jwt).toHaveBeenCalledWith('token', 'keys', expect.objectContaining({
    issuer, audience: resource, algorithms: ['RS256'], requiredClaims: ['exp', 'iat', 'sub', 'aud', 'client_id', 'jti'],
  }));
  allowed.mockResolvedValue(false);
  expect((await POST(request('Bearer token'))).status).toBe(401);
  expect(allowed).toHaveBeenCalledTimes(2);
});

it('logs the failure category without exposing token or identity data', async () => {
  const log = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    allowed.mockResolvedValue(false);
    expect((await POST(request('Bearer private-test-token'))).status).toBe(401);
    expect(log).toHaveBeenCalledWith('MCP access token rejected: allowlist');
    expect(JSON.stringify(log.mock.calls)).not.toContain('private-test-token');
    expect(JSON.stringify(log.mock.calls)).not.toContain(payload[IDENTITY_CLAIM].email);
  } finally {
    log.mockRestore();
  }
});

it.each([
  ['wrong token type', { ...payload }, 'JWT'],
  ['non-Google user', { ...payload, sub: 'auth0|123' }, 'at+jwt'],
  ['unverified email', { ...payload, [IDENTITY_CLAIM]: { email: 'person@example.com', email_verified: false, provider: 'google-oauth2' } }, 'at+jwt'],
  ['missing identity', { ...payload, [IDENTITY_CLAIM]: undefined }, 'at+jwt'],
  ['missing client identifier', { ...payload, client_id: undefined }, 'at+jwt'],
])('rejects %s', async (_label, claims, typ) => {
  jwt.mockResolvedValue({ payload: claims, protectedHeader: { alg: 'RS256', typ } });
  expect((await POST(request('Bearer token'))).status).toBe(401);
  expect(createRecipe).not.toHaveBeenCalled();
  expect(updateRecipe).not.toHaveBeenCalled();
});

it.each(['create_recipe', 'update_recipe', 'list_tags', 'delete_tag'])('never dispatches unauthenticated %s', async (name) => {
  const denied = await POST(new Request(resource, {
    method: 'POST',
    headers: { host: 'recipes.example.com', 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: name === 'delete_tag' ? { tag: 'Dinner' } : {} } }),
  }));
  expect(denied.status).toBe(401);
  expect(createRecipe).not.toHaveBeenCalled();
  expect(updateRecipe).not.toHaveBeenCalled();
  expect(getTagNames).not.toHaveBeenCalled();
  expect(removeTag).not.toHaveBeenCalled();
});

it('rejects missing scope and expired tokens before dispatch', async () => {
  jwt.mockResolvedValue({ payload: { ...payload, scope: '' }, protectedHeader: { alg: 'RS256', typ: 'at+jwt' } });
  expect((await POST(request('Bearer token'))).status).toBe(403);
  jwt.mockResolvedValue({ payload: { ...payload, exp: 1 }, protectedHeader: { alg: 'RS256', typ: 'at+jwt' } });
  expect((await POST(request('Bearer token'))).status).toBe(401);
  expect(createRecipe).not.toHaveBeenCalled();
});

it('serves all tools to a non-Claude SDK client and permits authenticated writes', async () => {
  const recipeId = 'a'.repeat(24);
  const recipe: Recipe = {
    id: recipeId, name: 'Soup', ingredients: [{ ingredients: ['1 cup lentils'] }],
    directions: ['Simmer until tender.'], sourceKind: 'manual',
    tags: [], notes: [], createdAt: new Date(), updatedAt: new Date(),
  };
  jest.mocked(createRecipe).mockResolvedValue(recipe);
  jest.mocked(getRecipe).mockResolvedValue(recipe);
  jest.mocked(updateRecipe).mockResolvedValue({ ...recipe, name: 'Updated soup' });
  jest.mocked(markRecipeAsViewed).mockResolvedValue(undefined);
  const client = new Client({ name: 'test-client', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: (url, init) => {
      const headers = new Headers(init?.headers);
      headers.set('host', 'recipes.example.com');
      headers.set('authorization', 'Bearer token');
      return POST(new Request(url, { ...init, headers }));
    },
  });
  try {
    await client.connect(transport);
    const list = await client.listTools();
    expect(Object.fromEntries(list.tools.map(({ name, annotations }) => [name, annotations]))).toEqual({
      create_recipe: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      delete_tag: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      get_recipe: { readOnlyHint: true, openWorldHint: false },
      list_recipes: { readOnlyHint: true, openWorldHint: false },
      list_tags: { readOnlyHint: true, openWorldHint: false },
      update_recipe: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    });
    for (const name of ['create_recipe', 'update_recipe']) {
      expect(list.tools.find(tool => tool.name === name)?.description).toMatch(/call list_tags.*reuse/i);
    }
    const result = await client.callTool({
      name: 'create_recipe',
      arguments: { name: 'Soup', ingredients: [{ ingredients: ['water'] }], directions: ['Boil'] },
    });
    expect(result.isError).not.toBe(true);
    expect(createRecipe).toHaveBeenCalledTimes(1);
    expect(markRecipeAsViewed).toHaveBeenCalledWith(recipeId);
    const updated = await client.callTool({ name: 'update_recipe', arguments: { id: recipeId, name: 'Updated soup' } });
    expect(updated.isError).not.toBe(true);
    expect(updateRecipe).toHaveBeenCalledTimes(1);
    const invalid = await client.callTool({ name: 'create_recipe', arguments: { name: '' } });
    expect(invalid.isError).toBe(true);
    expect(createRecipe).toHaveBeenCalledTimes(1);

    jest.mocked(getTagNames).mockResolvedValue(['Dinner', 'dinner', 'unused']);
    const tags = await client.callTool({ name: 'list_tags', arguments: {} });
    expect(tags.isError).not.toBe(true);
    expect(tags.content).toEqual([{ type: 'text', text: JSON.stringify({ tags: ['Dinner', 'dinner', 'unused'] }, null, 2) }]);

    const invalidTag = await client.callTool({ name: 'delete_tag', arguments: { tag: '' } });
    expect(invalidTag.isError).toBe(true);
    expect(removeTag).not.toHaveBeenCalled();

    jest.mocked(removeTag).mockResolvedValueOnce(undefined);
    const deleted = await client.callTool({ name: 'delete_tag', arguments: { tag: 'Dinner' } });
    expect(deleted.isError).not.toBe(true);
    expect(deleted.content).toEqual([{ type: 'text', text: JSON.stringify({ success: true }, null, 2) }]);
    expect(removeTag).toHaveBeenCalledWith('Dinner');

    jest.mocked(removeTag).mockRejectedValueOnce(new Error('Tag deletion failed'));
    const failed = await client.callTool({ name: 'delete_tag', arguments: { tag: 'Dinner' } });
    expect(failed.isError).toBe(true);
  } finally {
    await client.close();
  }
});
