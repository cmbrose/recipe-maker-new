# MCP tools

`tools.ts` registers tool definitions in `tools/`. Each definition supplies a
Zod input schema and a handler; `app/api/mcp/route.ts` registers them with the
official MCP SDK. The route authenticates every request before SDK dispatch,
and `auth.ts` verifies the access token and checks the user allowlist.

When adding a tool, define its schema and handler, add it to `MCP_TOOLS`, and
add focused tests. Tool handlers should not assume the website's browser
session is available. See `MCP_INTEGRATION.md` for OAuth setup and client
configuration.
