# MCP integration

The MCP endpoint is `https://brose-recipes.com/api/mcp`. It uses the official
SDK's Streamable HTTP transport and accepts OAuth access tokens for **every**
operation, including listing tools and recipes. Browser NextAuth cookies are
not MCP credentials. Authorized users can call `list_recipes`, `get_recipe`,
`create_recipe`, and `update_recipe`. The SDK negotiates modern and supported
legacy Streamable HTTP protocol versions.

`list_recipes` accepts search, tags, source kind, sort, page and limit filters.
`get_recipe` takes a recipe ID. `create_recipe` takes a name, ingredient groups
and directions, with optional timing, servings, URLs, tags and notes.
`update_recipe` takes an ID and optional replacement fields or indexed array
updates. Clients receive the complete argument schemas through `tools/list`.
Create and update responses link to the recipe on the configured MCP resource
origin, so a staging deployment returns staging links rather than production links.

The server is an OAuth resource server, not an authorization server. It
advertises its issuer through
`/.well-known/oauth-protected-resource/api/mcp`, validates signed, expiring
RFC 9068 access tokens and checks the existing email allowlist on every
request. Removing an email from the allowlist immediately blocks future MCP
requests, including those with otherwise valid tokens. The application does
not issue or store OAuth tokens.

## Configure Auth0

Create an Auth0 tenant and a Google social connection with your own Google
OAuth credentials. This is separate from the website's NextAuth Google client.
Confirm the tenant's pricing and client-registration features before use.

1. Create an Auth0 API with identifier
   `https://brose-recipes.com/api/mcp`, signing algorithm RS256, token profile
   `rfc9068_profile` or `rfc9068_profile_authz`, and scope `mcp:access`.
   Enable the Resource Parameter Compatibility Profile and issuer in
   authorization responses as described in the
   [Auth0 MCP guide](https://auth0.com/ai/docs/mcp/get-started/authorization-for-your-mcp-server).
   Ensure the API grants `mcp:access` to authorized users and clients. Enable
   **Allow Offline Access** if clients should obtain refresh tokens; without it,
   Claude may require another sign-in when its access token expires. Apply the
   same setting separately to the staging API when testing refresh.
2. Enable only the Google social connection for MCP clients. Disable account
   linking for these users, and ensure the Auth0 primary profile's verified
   email is sourced exclusively from that Google identity. Never allow users
   or clients to edit the identity claim described below.
3. Configure authorization-code flow with S256 PKCE, short-lived access tokens,
   and strict client-specific redirect URI validation. Use standards-based
   CIMD or a securely registered client as supported by the tenant and client.
   Public-client refresh tokens must be rotated or sender-constrained; verify
   the client and Auth0 settings support this before enabling offline access.
   Auth0's dynamic CIMD is an early-access feature; verify availability and
   exact discovery metadata in the tenant. Do not enable unrestricted
   registration solely as a workaround for an incompatible client.
4. Add and deploy this **Post Login Action**, then add it to the login flow.
   Its security contract is required by the MCP server. The action only adds
   the claim for the listed APIs and rejects profiles that aren't a single
   verified Google identity. Add each isolated staging API identifier to the
   list when it is configured and remove it when that API is retired. Verify
   these Auth0 event fields with the actual tenant, including refresh-token
   exchanges, before production:

   ```javascript
   exports.onExecutePostLogin = async (event, api) => {
     const resources = [
       'https://brose-recipes.com/api/mcp',
       'https://recipe-maker-mcp-staging.proudglacier-af1367a2.centralus.azurecontainerapps.io/api/mcp',
     ];
     if (!resources.includes(event.resource_server?.identifier)) return;
     const user = event.user;
     if (
       event.connection?.strategy !== 'google-oauth2' ||
       !user.user_id?.startsWith('google-oauth2|') ||
       user.identities?.length !== 1 ||
       user.identities[0].provider !== 'google-oauth2' ||
       user.email_verified !== true ||
       !user.email
     ) {
       api.access.deny('A verified Google identity is required.');
       return;
     }
     api.accessToken.setCustomClaim('https://brose-recipes.com/mcp/identity', {
       email: user.email,
       email_verified: true,
       provider: 'google-oauth2',
     });
   };
   ```

5. Add each user's Google email to the existing allowlist with
   `pnpm user:add <email>`. Set the following GitHub repository variables
   before production deployment:

   | Variable | Value |
   | --- | --- |
   | `MCP_AUTH_ISSUER` | The exact HTTPS Auth0 issuer, including trailing `/`, e.g. `https://tenant.auth0.com/` |
   | `MCP_RESOURCE_URL` | `https://brose-recipes.com/api/mcp`, exactly matching the Auth0 API identifier |

   Both must be set or MCP returns HTTP 503; there is no unauthenticated
   fallback. The website's existing Google login is unchanged. For local
   development, a resource URL such as `http://localhost:3000/api/mcp` is
   permitted, but it must have a matching Auth0 API and Action resource value.
   Keep issuer settings and credentials out of untrusted configuration.

## Connect clients

Any compatible MCP client can use the endpoint and standard OAuth discovery.
Client registration is managed by Auth0; it is not restricted to Claude in the
resource server. Configure and validate redirect URIs for each registered
client according to the provider and client documentation.

For the owner's Claude Desktop personal custom connector, add the endpoint URL
as a custom connector and follow the sign-in flow. Claude's hosted connector
uses the callback documented in
[Claude connector authentication](https://claude.com/docs/connectors/building/authentication);
it is different from the loopback callback for managed native connections.
Claude selects CIMD only when the issuer advertises the required metadata and
otherwise may attempt dynamic registration. Verify the actual tenant and client
flow before enabling production. Another MCP client may require separate
registration or a different supported transport version.

## Local development and validation

Use Node and pnpm versions from `.nvmrc` and `package.json`, then install with
`pnpm install --frozen-lockfile`. To run the automated checks without Auth0 or
a database, run:

```bash
pnpm exec jest --runInBand
pnpm lint
pnpm exec next typegen && pnpm exec tsc --noEmit
pnpm build
```

The MCP tests use a test JWKS and mocked services; they do not prove a real
Auth0 login, refresh, client registration, or database write works.

For interactive testing, use a **separate, empty development database**, never
production data. Set its connection string in `.env.local` (do not commit it),
and set `COSMOS_DB_NAME` to the isolated database name. The application defaults
to `recipe-maker` if this variable is omitted, so check the value before
starting the server or writing data. Set `MCP_AUTH_ISSUER` and
`MCP_RESOURCE_URL` in `.env.local`, start with `pnpm dev`, and use the exact
resource URL as a separate Auth0 API identifier. A local `http://localhost`
resource is accepted by the application, but the authorization provider and
client must also support that identifier and be able to reach the endpoint;
a hosted Claude connector cannot reach your machine's localhost.

The allowlist CLI loads `.env`, not `.env.local`. Set the connection string
and database name in the CLI environment explicitly, for example by loading
them securely from your development secret store, then run `pnpm user:list`
and `pnpm user:add <test-google-email>`. Confirm both the account and database
name before running the command: it changes the selected database. Do not copy
production allowlists or connection strings into test fixtures.

## Isolated hosted development deployment

Use a separate Container App and image tag, not the production app or the
production deployment workflow. Point `COSMOS_DB_CONNECTION_STRING` at a
development Cosmos account and explicitly set `COSMOS_DB_NAME` to its isolated
test database. Store the connection string and any application secrets as
Container App secrets, not in source, image layers, logs, or shell history.
Use a separate Auth0 API whose identifier is exactly the staging app's HTTPS
`/api/mcp` URL; set `MCP_RESOURCE_URL` to that same URL and `MCP_AUTH_ISSUER`
to the tenant's issuer, including its trailing slash. The Post Login Action
must apply the same verified-Google checks to the staging resource, and the
test client needs an explicit grant for that API.

For this project, the isolated test database is `recipe-maker-mcp-test` in the
`recipe-maker-cosmos-dev` account in resource group `recipe-maker-rg`. Its
`AllowedUser` and `Recipe` collections are for disposable test data. This is
separate from the existing `recipe-maker` database. Verify the selected account
and `COSMOS_DB_NAME` before using the allowlist CLI or performing writes.
The staging Container App is `recipe-maker-mcp-staging` in that resource group,
with endpoint
`https://recipe-maker-mcp-staging.proudglacier-af1367a2.centralus.azurecontainerapps.io/api/mcp`.
Leave `DATA_BACKEND` unset so staging continues to use the isolated Cosmos
database, including when integrating the SQL migration work in PR #21.

After deployment, check the staging metadata and unauthenticated challenge
using the URLs below with `STAGING_ORIGIN` set to the staging HTTPS origin:

```bash
curl -i "$STAGING_ORIGIN/.well-known/oauth-protected-resource/api/mcp"
curl -i "$STAGING_ORIGIN/api/mcp"
```

Confirm the metadata advertises the staging resource and issuer, and the MCP
endpoint returns 401 with a metadata challenge. With an authorized client,
check sign-in, listing, create and update against test data only; verify denial
for an unallowlisted account and after removing an account from the allowlist.
Also validate PKCE, redirect rejection, and refresh against the real provider.
These live checks are separate from the automated tests. Keep the staging app
and test database isolated, and stop or remove test resources when no longer
needed according to the owner's retention preference.

The staging tenant has rejected an unregistered Claude callback, a missing PKCE
challenge, and a `plain` challenge. An S256 request reached the login page; this
alone does not validate the token exchange or refresh flow. Claude subsequently
connected and made authorized calls. During refresh testing, Auth0 recorded a
successful refresh exchange after offline access was enabled. The owner
reported that a later staging request after six minutes refreshed and worked
without another sign-in, and an immediate subsequent request also worked.
An earlier attempt involved retries for an unknown reason. Confirm public-client
refresh token rotation or sender-constraining in the Auth0 client configuration.

## Verify and troubleshoot

An unauthenticated request should receive HTTP 401 and a
`WWW-Authenticate` header pointing to the protected-resource metadata:

```bash
curl -i https://brose-recipes.com/api/mcp
curl -i https://brose-recipes.com/.well-known/oauth-protected-resource/api/mcp
```

Use an MCP client for authenticated calls; do not put access tokens in URLs,
logs, shell history, or source control. A 503 indicates missing or invalid
resource-server configuration; 401 indicates missing/invalid identity or token;
403 can indicate insufficient scope or a rejected Origin/Host. Check Auth0's
issuer, API audience, token profile, scope, verified identity claim and the
database allowlist. Check rate limits and client user-agent filtering if a
hosted connector is blocked. Do not weaken redirect checks or expose writes
while troubleshooting.

Before merging a production rollout, smoke-test discovery, Google sign-in,
denial for non-allowlisted users, and create/update with an allowlisted user.
To roll back safely, unset an MCP variable to disable the endpoint; do not
restore the old unauthenticated handler or file-backed OAuth store.
