import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { OAuthError, OAuthErrorCode, requireBearerAuth, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/server';
import type { OAuthTokenVerifier } from '@modelcontextprotocol/server';
import { isEmailAllowed } from '@/lib/services/user-service';
import { z } from 'zod';
import type { McpAuthConfig } from './config';

export { getMcpAuthConfig } from './config';
export type { McpAuthConfig } from './config';

export const MCP_SCOPE = 'mcp:access';
export const IDENTITY_CLAIM = 'https://brose-recipes.com/mcp/identity';
const identitySchema = z.object({
  email: z.string().email(),
  email_verified: z.literal(true),
  provider: z.literal('google-oauth2'),
});

const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
const loggedClaims = new Set(['iss', 'aud', 'iat', 'exp', 'sub', 'client_id', 'jti']);

function getKeys(issuer: string) {
  let keys = keySets.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL('.well-known/jwks.json', issuer));
    keySets.set(issuer, keys);
  }
  return keys;
}

function invalidToken(): OAuthError {
  return new OAuthError(OAuthErrorCode.InvalidToken, 'Invalid access token');
}

function rejectToken(reason: string): never {
  console.warn(`MCP access token rejected: ${reason}`);
  throw invalidToken();
}

export function createMcpVerifier(config: McpAuthConfig, allowedEmail = isEmailAllowed): OAuthTokenVerifier {
  return {
    async verifyAccessToken(token) {
      let verified;
      try {
        verified = await jwtVerify(token, getKeys(config.issuer), {
          issuer: config.issuer,
          audience: config.resource.href,
          algorithms: ['RS256'],
          requiredClaims: ['exp', 'iat', 'sub', 'aud', 'client_id', 'jti'],
        });
      } catch (error) {
        if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) {
          const claim = 'claim' in error && typeof error.claim === 'string' && loggedClaims.has(error.claim)
            ? ` (${error.claim})`
            : '';
          rejectToken(`signature or standard claims${claim}`);
        }
        console.error('MCP token verification unavailable:', error);
        throw error;
      }

      const { payload, protectedHeader } = verified;
      const identity = identitySchema.safeParse(payload[IDENTITY_CLAIM]);
      if (protectedHeader.typ !== 'at+jwt') rejectToken('token type');
      if (typeof payload.sub !== 'string' || !payload.sub.startsWith('google-oauth2|')) rejectToken('subject');
      if (typeof payload.client_id !== 'string' || !payload.client_id) rejectToken('client identifier');
      if (typeof payload.jti !== 'string' || !payload.jti) rejectToken('token identifier');
      if (typeof payload.exp !== 'number') rejectToken('expiration');
      if (!identity.success) rejectToken('verified Google identity');
      if (!await allowedEmail(identity.data.email)) {
        rejectToken('allowlist');
      }
      return {
        token,
        clientId: payload.client_id,
        expiresAt: payload.exp,
        scopes: typeof payload.scope === 'string' ? payload.scope.split(' ').filter(Boolean) : [],
        resource: config.resource,
        extra: { email: identity.data.email.toLowerCase() },
      };
    },
  };
}

export function createMcpAuthGate(config: McpAuthConfig) {
  return requireBearerAuth({
    verifier: createMcpVerifier(config),
    expectedResource: config.resource,
    requiredScopes: [MCP_SCOPE],
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(config.resource),
  });
}
