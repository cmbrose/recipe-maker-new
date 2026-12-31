import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { requireBearerAuth } from '@modelcontextprotocol/server';
import { createMcpVerifier, IDENTITY_CLAIM, MCP_SCOPE } from '../../auth';

async function main() {
  const issuer = 'https://real-jwt-test.example/';
  const resource = new URL('https://recipes.example.com/api/mcp');
  const config = { issuer, resource };
  const identity = { email: 'person@example.com', email_verified: true, provider: 'google-oauth2' };
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  console.warn = () => {};
  globalThis.fetch = async (input) => {
    assert.equal(String(input), `${issuer}.well-known/jwks.json`);
    return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
  };
  const verifier = createMcpVerifier(config, async () => true);
  const gate = requireBearerAuth({ verifier, requiredScopes: [MCP_SCOPE], expectedResource: resource });

  async function signed(overrides: { issuer?: string; audience?: string; expiry?: number } = {}) {
    return new SignJWT({ scope: MCP_SCOPE, client_id: 'test', [IDENTITY_CLAIM]: identity })
      .setProtectedHeader({ alg: 'RS256', typ: 'at+jwt', kid: 'test-key' })
      .setIssuer(overrides.issuer ?? issuer)
      .setAudience(overrides.audience ?? resource.href)
      .setSubject('google-oauth2|123')
      .setJti('unique-token')
      .setIssuedAt()
      .setExpirationTime(overrides.expiry ?? Math.floor(Date.now() / 1000) + 3600)
      .sign(privateKey);
  }
  async function verify(token: string) {
    return gate(new Request(resource, { headers: { authorization: `Bearer ${token}` } }));
  }
  try {
    const valid = await signed();
    assert(!(await verify(valid) instanceof Response));
    for (const token of [
      `${valid.slice(0, -4)}AAAA`,
      await signed({ expiry: 1 }),
      await signed({ issuer: 'https://other.example/' }),
      await signed({ audience: 'https://other.example/api/mcp' }),
    ]) {
      const result = await verify(token);
      assert(result instanceof Response);
      assert.equal(result.status, 401);
    }
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
