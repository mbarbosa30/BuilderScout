# BuilderScout – Builders Infrastructure DeFi Primitive

## Overview

BuilderScout exists to help builders become self-sustainable. Powered by Zeno (zeno.vision) and Talent Protocol (talent.app), it discovers great builders on X, evaluates their work on potential (not vanity metrics), and launches community-driven fair tokens for qualifying projects on Base via @bankrbot. Trading fees from every token flow back to builders and their communities — turning real innovation into an ongoing income stream. The market reacts in real-time to builder growth and engagement. $SCOUT is the builder index token that ties all graduated projects together.

The application is a full-stack TypeScript project with a React frontend and Express backend, backed by PostgreSQL. The dashboard uses a **collapsible sidebar navigation** (fixed on lg+ screens, overlay on mobile) with grouped sections: Scouting (Scout Feed, Chat), Market (Launches, Graduated), Intelligence (Discover, Decision Log), System (Settings, How It Works). The Scout URL input and action buttons (Scan Now, Start/Stop Auto-Scout, Add Project) live inside the Feed tab only. Settings has sub-navigation for quick section jumping (Identity, Targets, Engine, AI Model, Behavior, Users).

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript, bundled via Vite
- **Routing**: Wouter (lightweight client-side router) — single main route (`/` → Dashboard)
- **State Management**: TanStack React Query for server state; local React state for UI
- **UI Components**: shadcn/ui (new-york style) built on Radix UI primitives with Tailwind CSS v4
- **Styling**: Tailwind CSS with CSS variables for theming, light/dark mode toggle with localStorage persistence (defaults to dark). Inline script in `index.html` prevents theme flicker on load. Custom font (Geist / Geist Mono)
- **Path aliases**: `@/` → `client/src/`, `@shared/` → `shared/`, `@assets/` → `attached_assets/`

### Backend
- **Runtime**: Node.js with Express 5, TypeScript compiled via tsx
- **API Pattern**: RESTful JSON API under `/api/` prefix
- **HTTP Server**: Node's `createServer` wrapping Express (supports both Vite dev middleware and static serving in production)
- **Development**: Vite dev server with HMR served through Express middleware
- **Production**: Client built to `dist/public/`, server bundled to `dist/index.cjs` via esbuild

### API Endpoints
- `GET/POST /api/scouts` — List and create scouting entries
- `PATCH/DELETE /api/scouts/:id` — Update or remove a scout
- `GET/POST /api/winners` — List and create winner entries
- `PATCH/DELETE /api/winners/:id` — Update or remove a winner
- `GET/POST /api/messages` — Chat message history
- `GET/POST /api/history` — Agent decision history log
- `GET/PUT /api/config/:key` — Key-value configuration store

### Database
- **Database**: PostgreSQL (required, via `DATABASE_URL` environment variable)
- **ORM**: Drizzle ORM with `drizzle-zod` for schema validation
- **Schema location**: `shared/schema.ts` (shared between client and server)
- **Migration tool**: `drizzle-kit push` (schema push, no migration files needed)
- **Connection**: `pg.Pool` in `server/db.ts`

### Database Tables
1. **scouts** — Scouting activity feed (author, project, ticker, tokenAddress, score, status, volume, description, agent notes, tweet URL)
2. **winners** — Marked successful launches (name, author, ticker, tags array, reference flag)
3. **messages** — Chat conversation history (role, text)
4. **history_logs** — Agent decision audit log (action, reason)
5. **config** — Key-value settings store (key, value)
6. **builders** — Persistent builder profiles from Talent Protocol (talentId unique, displayName, bio, imageUrl, mainWallet, humanCheckmark, tags, mainRole, rankPosition, score, twitterHandle, githubHandle, discoveredAt, updatedAt)
7. **builder_reviews** — AI deep review results (builderId, reviewText, overallScore, twitterScore, githubScore, builderProfileScore, reviewedAt)

### Storage Layer
- `server/storage.ts` implements `IStorage` interface with `DatabaseStorage` class
- All database operations use Drizzle query builder
- Interface-based design allows swapping storage implementations

### Build System
- **Dev**: `tsx server/index.ts` runs the server with Vite middleware for HMR
- **Build**: Custom `script/build.ts` runs Vite build for client, then esbuild for server
- **Server bundling**: Allowlisted dependencies are bundled into the server output to reduce cold start times; others are kept external
- **Output**: `dist/public/` (client static files), `dist/index.cjs` (server bundle)

### Key Design Decisions
- **Shared schema**: The `shared/` directory contains Drizzle schema and Zod validators used by both frontend and backend, ensuring type safety across the stack
- **Dark-first UI**: The app defaults to dark mode, fitting the crypto/agent aesthetic
- **Single-page dashboard**: All functionality lives on one page with tab-based navigation (feed, chat, winners, settings, history)
- **Authentication**: Custom email/password auth with bcrypt password hashing (`server/auth.ts`). Sessions stored in PostgreSQL via `connect-pg-simple`. All API routes protected with `isAuthenticated` middleware. Landing page with login/register forms shown for unauthenticated users.
- **Admin system**: First registered user is automatically admin. Public registration is closed after that. Admins can create/delete users and toggle admin status via `/api/admin/users` endpoints and the User Management UI in the Settings tab.

## External Dependencies

### Required Services
- **PostgreSQL**: Primary database, connected via `DATABASE_URL` environment variable. Must be provisioned before the app can start.

### Key npm Packages
- **drizzle-orm / drizzle-kit**: Database ORM and migration tooling
- **express v5**: HTTP server framework
- **@tanstack/react-query**: Async state management for API calls
- **wouter**: Client-side routing
- **zod / drizzle-zod**: Runtime schema validation
- **connect-pg-simple**: PostgreSQL session store (available but sessions not fully wired)
- **Radix UI**: Headless UI primitives (accordion, dialog, dropdown, tabs, toast, tooltip, etc.)
- **Tailwind CSS v4**: Utility-first CSS framework via Vite plugin
- **Vite**: Frontend build tool and dev server
- **esbuild**: Server bundling for production

### Replit-Specific Integrations
- **@replit/vite-plugin-runtime-error-modal**: Dev error overlay
- **@replit/vite-plugin-cartographer**: Dev tooling (dev only)
- **@replit/vite-plugin-dev-banner**: Dev environment banner (dev only)
- **vite-plugin-meta-images**: Custom plugin for OpenGraph meta tag injection with Replit deployment URLs

### External API Integrations
- **X (Twitter) API** (`server/services/twitter.ts`): Search tweets, post replies, send DMs, user lookup. Uses `twitter-api-v2` npm package. Read operations use Bearer Token (`X_BEARER_TOKEN`), write operations require full OAuth (`X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`). Bearer Token configured, write keys pending.
- **Automated Scouting** (`server/services/scout.ts`): Background service that periodically searches X using configured keywords/watched accounts, scores tweets with Grok AI, enriches with Talent Protocol scores, and adds qualifying projects to the feed. Supports start/stop, manual scan, and configurable frequency. Auto-fetches the list of accounts @BuilderScout follows on X and includes their tweets in scans (cached for 30 minutes).
- **Talent Protocol API** (`server/services/talent.ts`): Builder reputation scores, profile lookup, identity search, builder discovery with socials lookup, and event timeline. Uses endpoints at `https://api.talentprotocol.com/`. Auth via `X-API-KEY` header with `TALENT_API_KEY` secret. Primary endpoint: `/search/advanced/profiles` with `tags` filter (only working filter — `score`, `human_checkmark` filters are ignored by API). Sync and discover use tag-based queries (`developer`, `founder`, `ai`, `blockchain`, `defi`, etc.) to get real builders with scores, then sort client-side by score descending. Enriches each with X handles via `/socials` endpoint (batched with concurrency=5, cached 30 min). Events API (`/search/advanced/events`) provides on-chain activity timeline per builder (smart contract deployments, basename creation, etc.) filterable by type, date range, and profile UUID. Also `getCredentialsMeta()` for available credential filters. Configured and working.
- **GitHub API** (`server/services/github.ts`): Public profile and repo data for builder credibility scoring. Fetches user profile (repos, followers, account age), top repos (stars, forks, languages, last push date, homepage URL, fork status), and generates a structured summary string for AI prompts. No auth required (60 req/hr rate limit). 1-hour in-memory cache per handle. Integrated into AI scoring pipeline.
- **Traction Analysis** (`server/services/traction.ts`): Project traction scoring for builders. Analyzes a builder's GitHub repos (non-forks only) to measure real-world adoption. Data sources: GitHub activity metrics (commit frequency via `/stats/commit_activity`, contributor count via Link header, community health score), X social buzz (tweet count + engagement for project URLs), Hacker News mentions, Tranco global traffic ranking (free), npm download counts (free), Wayback Machine web presence, GitHub ecosystem search. Computes traction level (High/Medium/Low/None) based on thresholds. Results stored in `builders.traction` jsonb column. 1-hour cache.
  - Social buzz now uses builder's X handle directly: searches own tweets (`from:handle`), mentions (`@handle`), and project URL/name tweets separately. Up to 100 results per query. Tweet IDs are deduped across queries to avoid double-counting. Engagement score computed as `likes + retweets×3 + replies×2` and used in traction level thresholds alongside tweet count.
  - GitHub activity samples top 15 repos (up from 8), NPM package detection checks top 20 repos (up from 10).
- **DexScreener API** (`server/services/dexscreener.ts`): Token pair search, price/volume/liquidity data. No auth required. Supports Base chain filtering. Configured and working.
- **xAI Grok API**: For natural language chat with the agent. Using `grok-4-1-fast` model. Configured and working.

### API Routes for Integrations
- `GET /api/integrations/status` — Check which integrations are configured
- `GET /api/twitter/search?q=` — Search tweets
- `POST /api/twitter/reply` — Post a reply (blocked when paused)
- `POST /api/twitter/dm` — Send a DM (blocked when paused)
- `GET /api/twitter/user/:username` — Look up a user
- `GET /api/twitter/following/:username` — Get list of accounts a user follows
- `GET /api/talent/profile?id=` — Get a builder profile
- `GET /api/talent/score?id=` — Get a builder score
- `GET /api/talent/search?q=` — Search profiles by identity
- `GET /api/talent/top` — Get top builders
- `GET /api/builders` — List stored builders from DB (with filters: hasTwitter, hasGithub, minScore, limit, offset, search)
- `GET /api/builders/stats` — Return total count, count with twitter, count with github
- `POST /api/builders/sync` — Trigger a sync cycle (fetches next batch from Talent API and saves to DB)
- `POST /api/builders/add` — Add a builder by X username (looks up Talent Protocol profile, fetches socials, saves to DB)
- `DELETE /api/builders/clear` — Clear all builders from the database
- `DELETE /api/builders/:id` — Remove a builder
- `GET /api/builders/:id/review` — Get latest AI deep review for a builder
- `POST /api/builders/:id/review` — Trigger a new AI deep review (fetches X tweets, GitHub data, analyzes with Grok)
- `GET /api/builders/:id/traction` — Get stored traction analysis for a builder
- `POST /api/builders/:id/traction` — Trigger fresh traction analysis (GitHub repos, npm, Tranco, Wayback)
- `GET /api/builders/:id/credentials` — Get stored Talent Protocol credential data for a builder
- `POST /api/builders/:id/credentials` — Fetch fresh credential data points from Talent Protocol (GitHub contributions, onchain tx, rewards)
- `GET /api/builders/:id/events` — Fetch on-chain/platform events for a builder from Talent Protocol (query params: type, from, to, page)
- `GET /api/events/recent` — Fetch recent events across all builders by type (query params: type, from, to, page, perPage)
- `GET /api/dex/search?q=` — Search token pairs
- `GET /api/dex/token/:address` — Get pairs for a token address
- `GET /api/dex/pair/:chainId/:pairAddress` — Get specific pair
- `GET /api/dex/base/:symbol` — Get Base chain pairs for a symbol
- `GET /api/scout/status` — Get scouting service status (running, scanning, last scan time)
- `POST /api/scout/start` — Start automated scouting loop
- `POST /api/scout/stop` — Stop automated scouting loop
- `POST /api/scout/scan` — Trigger a manual scan cycle
- `POST /api/scout/evaluate-url` — Evaluate a single tweet URL (fetch, AI score, Talent Protocol enrichment)
- `GET /api/dex/tokens-bulk` — Get DexScreener data for all scouts with token addresses

### Planned Integrations (not yet implemented)
- **@bankrbot**: Token launch commands on Base blockchain
- **Telegram/Discord**: Future slash command triggers