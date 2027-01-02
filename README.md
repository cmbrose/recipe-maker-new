# Recipe Maker

A modern recipe organization and meal planning application built with TypeScript, Next.js, and Azure Cosmos DB.

## Features

- 📖 **Recipe Management**: Create, edit, and organize recipes with rich details
- 🌐 **URL Scraping**: Automatically import recipes from supported websites
- 🏷️ **Tag-Based Organization**: Categorize and filter recipes with tags
- 📋 **Menu Planning**: Create meal plans and collections of recipes
- 🔍 **Advanced Search**: Find recipes with powerful query syntax
- 🔐 **Google OAuth Authentication**: Secure authentication for write operations
- ⚡ **Real-time Updates**: Collaborative editing with live updates (planned)
- 📱 **Responsive Design**: Works seamlessly on desktop and mobile

## Tech Stack

### Frontend
- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript 5
- **Styling**: Tailwind CSS 4
- **State Management**: TanStack Query (React Query) - planned
- **UI Components**: shadcn/ui - planned

### Backend
- **Runtime**: Node.js 26+
- **API**: Next.js API Routes
- **Data access**: Azure Cosmos DB NoSQL SDK and Microsoft Entra ID
- **Validation**: Zod 4

### Database
- **Production**: Azure Cosmos DB for NoSQL with Entra authentication
- **Development**: Separate Azure Cosmos DB NoSQL account with Entra access

### Hosting
- **Deployment**: Azure Static Web Apps (planned)
- **CI/CD**: GitHub Actions (planned)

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

- Node.js 26+ and pnpm
- A separate Azure Cosmos DB NoSQL development account, Azure CLI and an Entra identity with database-scoped data access

### Installation

1. Install dependencies:
   ```bash
   pnpm install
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
   Initialize the tag catalog as described in `scripts/README.md`.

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
- `pnpm user:list`, `pnpm user:add`, `pnpm user:remove` - Manage the selected database's allowlist

## Database Setup

The application uses Azure Cosmos DB for NoSQL with Entra authentication.
See [`scripts/BACKUP.md`](scripts/BACKUP.md) for independent backups, restore
verification and recovery limitations.

## Authentication Setup

The application uses Google OAuth for authentication. Write operations (create, update, delete) require authentication, while read operations are public.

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

## Supported Recipe Sites (Planned)

The app will be able to automatically scrape recipes from:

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
  may require signing in again weekly. Existing sessions must sign in again.
- Crawlers are refused, `robots.txt` disallows everything and responses are marked `noindex`.
- Each request is logged as a JSON line. In Log Analytics:
  `ContainerAppConsoleLogs_CL | extend r = parse_json(Log_s) | where r.type == "request"`

## API Endpoints (Planned)

### Recipes

- `GET /api/recipes` - List recipes with filtering and pagination
- `GET /api/recipes/:id` - Get single recipe
- `POST /api/recipes` - Create manual recipe
- `POST /api/recipes/from-url` - Create recipe from URL
- `PUT /api/recipes/:id` - Update recipe
- `DELETE /api/recipes/:id` - Delete recipe

### Menus

- `GET /api/menus` - List all menus
- `GET /api/menus/:id` - Get single menu
- `POST /api/menus` - Create menu
- `PUT /api/menus/:id` - Update menu
- `DELETE /api/menus/:id` - Delete menu
- `POST /api/menus/:id/recipes` - Add recipe to menu
- `DELETE /api/menus/:id/recipes/:recipeId` - Remove recipe from menu

## Development Roadmap

See [../REWRITE_PLAN.md](../REWRITE_PLAN.md) for the complete migration plan.

### Phase 1: Foundation ✅ (Current)
- [x] Next.js project setup
- [x] Cosmos DB configuration
- [x] TypeScript type definitions
- [x] Project structure

### Phase 2: Data Layer (Next)
- [ ] Repository services
- [ ] Filtering and sorting logic
- [ ] Unit tests

### Phase 3: REST API
- [ ] Recipe endpoints
- [ ] Menu endpoints
- [ ] Query parser
- [ ] Validation with Zod

### Phase 4: Recipe Scraping
- [ ] Scraper infrastructure
- [ ] Port 8 site-specific parsers
- [ ] Background job processing

### Phase 5-6: Frontend
- [ ] UI components
- [ ] Recipe browsing and editing
- [ ] Menu management
- [ ] Search and filtering

### Phase 7: Real-time Updates
- [ ] Socket.io integration
- [ ] Live collaborative editing

### Phase 8-10: Production
- [ ] Data migration from old app
- [ ] Testing and optimization
- [ ] Deployment to Azure

## Testing (Planned)

```bash
pnpm test          # Unit tests
pnpm test:e2e      # End-to-end tests
```

## Migration Notes

This is a complete rewrite of the original `recipe-maker-rails` application. Key improvements:

- **Full TypeScript**: Type safety across the entire stack
- **Modern Stack**: Next.js 16 with App Router instead of Rails + Webpacker
- **Serverless Database**: Cosmos DB for NoSQL
- **Simplified Hosting**: Azure Static Web Apps instead of Kubernetes
- **60-70% Cost Reduction**: More efficient infrastructure
- **Latest React**: React 19 with Server Components

For detailed migration documentation, see [../REWRITE_PLAN.md](../REWRITE_PLAN.md).

## Contributing

This is a personal project being migrated from a Rails/React monolith. Contributions welcome after initial rewrite is complete.

## License

See [../LICENSE](../LICENSE) file.
