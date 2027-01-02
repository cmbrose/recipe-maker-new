# Recipe Maker

A modern recipe organization and meal planning application built with TypeScript, Next.js, and Azure Cosmos DB.

## Features

- 📖 **Recipe Management**: Create, edit, and organize recipes with rich details
- 🌐 **URL Scraping**: Automatically import recipes from supported websites
- 🏷️ **Tag-Based Organization**: Categorize and filter recipes with a persistent tag catalog; manage tags at `/tags`
- 📋 **Menu Planning**: Create meal plans and collections of recipes
- 🔍 **Advanced Search**: Find recipes with powerful query syntax
- 🔐 **Google OAuth Authentication**: Allowlisted write access
- 🔌 **MCP**: OAuth-protected recipe tools for compatible clients
- 📱 **Responsive Design**: Works seamlessly on desktop and mobile

## Tech Stack

### Frontend
- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript 5
- **Styling**: Tailwind CSS 4
- **State Management**: TanStack Query (React Query)
- **UI Components**: shadcn/ui-style components

### Backend
- **Runtime**: Node.js 26+
- **API**: Next.js API Routes
- **Data access**: Azure Cosmos DB NoSQL SDK and Microsoft Entra ID
- **Validation**: Zod 4

### Database
- **Production**: Azure Cosmos DB for NoSQL with Entra authentication
- **Development**: Separate Azure Cosmos DB NoSQL account with Entra access

### Hosting
- **Deployment**: Azure Container Apps, using a standalone Node.js image
- **CI/CD**: GitHub Actions

## Project Structure

```
recipe-maker/
├── app/                    # Next.js App Router pages and layouts
├── components/             # React components
│   ├── recipes/           # Recipe-related components
│   ├── menus/             # Menu-related components
│   └── shared/            # Shared/common components
├── lib/                   # Core libraries and utilities
│   ├── db/               # Database client and utilities
│   ├── services/         # Business logic services
│   ├── scrapers/         # Recipe site parsers
│   └── utils/            # Helper functions
├── types/                 # TypeScript type definitions
└── public/               # Static assets
```

## Getting Started

### Prerequisites

- Node.js 26+ and pnpm 11.29.1 (see `.nvmrc` and `package.json`)
- A separate Azure Cosmos DB NoSQL development account, Azure CLI and an Entra identity with database-scoped data access

### Installation

1. Install dependencies:
   ```bash
   pnpm install --frozen-lockfile
   ```

2. Set up environment variables:
   ```bash
   cp .env.example .env
   ```

3. Configure your database connection in `.env`:
   ```env
   COSMOS_NOSQL_ENDPOINT="https://your-dev-account.documents.azure.com:443/"
   COSMOS_NOSQL_DATABASE="recipe-maker-dev"
   COSMOS_IDENTITY_MODE="developer"
   ```

   Run `az login` with an identity granted data-plane access to the development
   database. Provision the `Recipe`, `Menu`, `AllowedUser`, and `Tag` containers
   with `/id` partition keys. Never use production as a development database.
   Initialize the tag catalog as described in [scripts/README.md](scripts/README.md).
   Configure Google OAuth and add a development allowlist entry as described in
   [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md). CLI scripts load `.env`,
   not `.env.local`; environment variables already set in the shell take precedence.

### Development

Run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

The app will automatically reload when you make changes.

### Content security policy

HTML is rendered dynamically with a fresh CSP script nonce per request and is
marked `private, no-store`. Do not cache HTML or React Server Component
responses at a CDN or reverse proxy: a cached response would reuse its nonce.
This disables static page rendering and increases server rendering work.
Static Next.js assets retain their normal caching.

Production `connect-src` permits same-origin requests and, if configured at
build time, the origin of `NEXT_PUBLIC_API_URL`. Set that variable to a
relative path or an HTTP(S) URL without credentials. The app uses same-origin
API calls by default; Google sign-in redirects the browser, MCP OAuth is
server-side, and Application Insights uses the server-side SDK. No browser
origins are required for those integrations. Development additionally permits
WebSockets and `unsafe-eval` for Next.js tooling. Inline styles remain allowed;
remote HTTPS images remain allowed for recipe images. Client-side Zod
validation runs without its eval-based JIT to comply with the production CSP.

The proxy applies the policy to maintenance, rejection and rate-limit
responses as well as requests forwarded to Next.js. Preserve its check order
and CSP handling when modifying the proxy.

### App icons

`assets/recipe-favicon.svg` is the logo source for `app/favicon.ico` and
`app/apple-icon.png`. The Apple icon is a 180x180 PNG with a solid green
background; iOS applies its own rounded corners. Next.js automatically adds
the `apple-touch-icon` link for this file so Safari uses the logo for
**Add to Home Screen**. Update both icons when changing the logo.

If an existing iPhone home-screen shortcut still shows an old icon, remove
it and add it again after the updated app is deployed.

### Available Scripts

- `pnpm dev` - Start development server with Turbopack
- `pnpm build` - Build for production
- `pnpm start` - Start production server
- `pnpm lint` - Run ESLint
- `pnpm test`, `pnpm test:watch` - Run Jest tests, once or in watch mode
- `pnpm db:seed` - Add sample recipes to a development account; requires
  `ALLOW_DEV_SEED=true` and `COSMOS_IDENTITY_MODE=developer`
- `pnpm user:list`, `pnpm user:add`, `pnpm user:remove` - Manage the selected database's allowlist

## Database Setup

The application uses Azure Cosmos DB for NoSQL with Entra authentication.
See [`scripts/BACKUP.md`](scripts/BACKUP.md) for independent backups, restore
verification and recovery limitations.

Recipe list queries push exact source and tag predicates to Cosmos, but retrieve
all matches before applying name search, sorting, and pagination in JavaScript.
This preserves literal case-insensitive regular-expression matching,
`localeCompare` name ordering, and viewed-date/null ordering. The API returns
full recipes, so projecting public fields would only omit legacy fields, not
the potentially large recipe contents; mutation reads must retain those legacy
fields for ETag retries. Server-side pagination or narrower projections are
deferred until their semantics and benefit are demonstrated against
representative data. Existing malformed or zero pagination values fall back to
defaults, and positive limits are clamped to 100 for compatibility.

## Authentication Setup

The application uses Google OAuth for web authentication. Recipe and menu reads
are public; writes require a current session and an email still on the allowlist.
MCP has separate OAuth authentication, including for reads.

### Quick Setup

1. Follow the detailed instructions in [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md)
2. Add your Google OAuth credentials to `.env`:
   ```env
   GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your-client-secret"
   AUTH_SECRET="generate-with-openssl-rand-base64-32"
   ```

### Protected Operations

**Recipes:**
- Create (manual) ✅ Auth Required
- Update ✅ Auth Required
- Delete ✅ Auth Required
- Create from URL ✅ Auth Required
- View/List/Search ❌ Public

**Menus:**
- Create/Update/Delete ✅ Auth Required
- Add/Remove/Reorder recipes ✅ Auth Required
- View/List ❌ Public

For detailed setup instructions, see [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md).

### Import from an iPhone share sheet

Create a shortcut in the Shortcuts app:

1. Create a shortcut, open its details, enable **Show in Share Sheet**, and set it to accept **URLs** and **Safari web pages**.
2. Add **Get URLs from Input** using the shortcut input.
3. Add **URL Encode** (Encode mode) using the URLs from the previous action. Encoding the entire recipe URL preserves its own query parameters.
4. Add a **Text** action containing `https://brose-recipes.com/recipes/new/from-url?url=` followed immediately by the URL Encoded magic variable.
5. Add **Open URLs**, using the Text action's output, and save the shortcut.

Share a supported recipe page to the shortcut. The import page displays the URL; sign in with an allowlisted Google account if prompted, review the URL, then tap **Import Recipe**. Opening the link or signing in does not import anything by itself. The shortcut opens a page instead of making an unauthenticated API request.

## Supported Recipe Sites

URL imports support:

- AllRecipes
- Budget Bytes
- Skinny Taste
- Half Baked Harvest
- Love and Lemons
- Yummy Toddler Food
- Sally's Baking Addiction
- King Arthur Baking
- Minimalist Baker

## Security and logging

- Anonymous clients are limited to 120 requests/minute per IP, including at most 40
  recipe, menu, or MCP requests. Signed-in web users and verified MCP users are
  each limited to 120 requests/minute per account; MCP clients without a web
  session are also subject to the anonymous IP limits. Limits are in-memory
  and per process; they assume a single replica and reset on restart.
- API request bodies are limited to 1 MiB, including streamed requests.
- Web sign-in requires a verified Google email; the allowlist is rechecked on
  every write. Sessions expire seven days after sign-in, so the phone shortcut
  may require signing in again weekly. Sessions issued before the current
  sign-in timestamp policy must sign in again.
- Crawlers are refused, `robots.txt` disallows everything and responses are marked `noindex`.
- Each request is logged as a JSON line. In Log Analytics:
  `ContainerAppConsoleLogs_CL | extend r = parse_json(Log_s) | where r.type == "request"`

## Testing

```bash
pnpm test
pnpm lint
pnpm exec next typegen && pnpm exec tsc --noEmit
```

## Reference

- [REST API](API_DOCUMENTATION.md)
- [Google sign-in and allowlist](GOOGLE_OAUTH_SETUP.md)
- [MCP integration](MCP_INTEGRATION.md)
- [Production deployment](PRODUCTION_DEPLOYMENT.md)
- [Operations scripts and backup](scripts/README.md)

## License

See [LICENSE](LICENSE).
