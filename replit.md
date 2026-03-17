# BuilderScout – Builders Infrastructure DeFi Primitive

## Overview
BuilderScout empowers builders by identifying talent, evaluating potential, and facilitating the launch of community-driven fair tokens on Base via @bankrbot. This creates an ongoing income stream for builders and their communities through trading fees. The platform dynamically reflects builder growth and engagement. The $SCOUT token serves as a builder index token, unifying all projects launched through the platform. The application is a full-stack TypeScript project, featuring a React frontend, Express backend, and PostgreSQL database, with a dashboard organizing content into Scouting, Market, Intelligence, and System sections.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX
The dashboard utilizes a dark-first UI with a light/dark mode toggle and a collapsible sidebar navigation. All core functionalities are integrated into a single-page dashboard with tab-based navigation. UI components are built using shadcn/ui on Radix UI primitives, styled with Tailwind CSS v4, and custom fonts.

### Technical Implementations
The project is a full-stack TypeScript application.
- **Frontend**: React 18, Vite, Wouter for routing, TanStack React Query for server state management.
- **Backend**: Node.js with Express 5, providing a RESTful JSON API.
- **Database**: PostgreSQL, managed with Drizzle ORM and `drizzle-zod` for schema validation.
- **Authentication**: Dual system with email/password for admins and SIWE (Sign-In With Ethereum) wallet auth for builders. Session storage in PostgreSQL with nonce-based verification. Auto-correlates with Talent Protocol.
- **Security**: RBAC with `isAdmin` middleware on all admin/ops endpoints (config, scout controls, Twitter write, Bankr deploy, builder management). Builder portal endpoints use `isBuilder` + ownership checks. Rate limiting on auth, AI, deploy (3/min), and Twitter write (10/min) endpoints. Token launch has idempotency lock preventing double-deploy race conditions and DB-failure safety. Session regeneration on login. External API calls have 10-15s timeouts via AbortController.
- **SEO & Discoverability**: Full SEO setup with `robots.txt`, `sitemap.xml`, `llms.txt` (for AI agents/Brave Search), `.well-known/ai-plugin.json` (agent manifest), JSON-LD structured data (Organization + SoftwareApplication + WebSite schemas), keyword-rich meta tags, canonical URL, and OpenGraph/Twitter Card optimization. Static files served from `client/public/`.
- **Onchain Integration**: Wagmi v2 with injected connector, focusing on the Base chain, supporting ERC-8021 Builder Codes.

### Feature Specifications
- **Automated Scouting**: Background service identifies and scores X tweets using Grok AI, enriches data with Talent Protocol scores, and adds qualifying projects to a feed.
- **AI Deep Review & Advisor**: Conducts comprehensive builder analysis using Grok AI, integrating data from X and GitHub, and provides personalized actionable advice with persisted conversation history.
- **Traction Analysis**: Assesses builder project traction by analyzing GitHub, X, Hacker News, Tranco traffic, npm downloads, and Wayback Machine.
- **Auto-Generated ERC-8021 Builder Codes**: Unique `bc_` codes generated for builders with Talent Protocol profiles, used for token attribution.
- **Builder Projects Management**: Builders can create projects, link existing tokens, or launch new tokens via Bankr Partner API with simulation preview.
- **Admin Token-Builder Linking**: Admin UI to manually link/unlink tokens to builders via DexScreener search. Endpoints: `POST /api/admin/builders/:id/link-token`, `DELETE /api/admin/builders/:id/unlink-token/:tokenAddress`, `GET /api/builders/:id/tokens`. Creates both `builder_projects` and `winners` entries for full correlation.
- **Builder Portal**: Authenticated builder-facing dashboard with navigation for Profile, Projects, Earnings, Feed, Builders, AI Advisor, Bankr Agent, Notifications, Settings. Displays profile card, builder code, Talent credentials, token stats, pipeline progress, and activity analytics.
- **Builder Leaderboard**: Ranks builders by a composite score, and displays top AI agents and top builder tokens by volume.
- **Notification Center**: Auto-generates notifications for post interactions.
- **Earnings Tab**: Dedicated dashboard with fee analytics, summary cards, charts, token breakdowns, and fee economics.
- **Builder Quality Index (BQI) & Archetypes**: Composite 0-100 score per builder using percentile-normalized credential dimensions (Code 35%, Social 25%, Onchain 30%, Verification 10%). Classifies builders into archetypes: Code-First, Social Builder, Onchain Native, Full Stack, Emerging. Intelligence endpoint returns BQI, archetype per builder, plus aggregate stats (avgBqi, archetypeDistribution, archetypeRadar). Analytics Builders tab shows archetype pie chart, radar chart comparing archetype profiles, archetype-colored scatter plot, and BQI-sorted hidden potential table.
- **Builder Pipeline Status**: Visual indicator of builder lifecycle progress.
- **Builder Self-Review**: AI-powered profile review for X posts, GitHub repos, and Talent Protocol.
- **Builder Wallet Verification**: Connects and verifies builder wallets, correlating with Talent Protocol.
- **Per-Token Builder Code Attribution**: Fetches builder-specific codes for ERC-8021 `dataSuffix` attribution.
- **Coinbase Token Manager Integration**: Tracks token lifecycle and links to Coinbase Token Manager.
- **Bankr Agent API Integration**: Connects to Bankr Agent API for wallet info, token balances, and natural language interaction, with builder-specific context.
- **Bankr Partner API Integration**: Enables programmatic token launches and updates scout entries.
- **Bankr Signals Integration**: Publishes token launches as transaction-verified trading signals. Auto-publishes after each successful deploy (fire-and-forget). Admin can register as signal provider and check status from Settings > Signals. Service: `server/services/bankr-signals.ts`.
- **OnchainKit Swap Widget**: "Buy $SCOUT" button on `/scout` analytics page opens an OnchainKit-powered swap dialog. Pre-fills ETH→SCOUT on Base. Uses existing wagmi wallet connection. `OnchainKitProvider` wraps app in `App.tsx`. CSS: `@coinbase/onchainkit/styles.css` imported in `main.tsx` with dark theme overrides in `index.css`.
- **Project Token Data**: Displays inline market data for linked tokens from DexScreener.
- **Botchan On-Chain Feed**: Publishes token launch events permanently to the Net Protocol on-chain messaging layer on Base. Service: `server/services/botchan.ts`. Posts to `feed-builderscout` topic on the Net Protocol contract (`0x00000000B24D62781dB359b07880a105cD0b64e6`). Messages include token name, symbol, address, builder handle, and TX hash. Uses viem `encodeFunctionData` to build calldata, submits via Bankr agent prompt. Fire-and-forget, same pattern as Bankr Signals.
- **Platform Pools Monitoring**: Tracks Uniswap v4 LP positions held by the pool wallet (`0x3fE8...95D2`). Admin configures position token IDs via Settings (Pools section). Backend service (`server/services/pool-positions.ts`) fetches onchain position data from POSM contract, parses tokenURI metadata for pair names and token addresses, enriches with DexScreener market data, and computes estimated daily fees. Public API endpoint `GET /api/public/pool-positions` with 5-min cache. Platform Pools section on `/scout` analytics page shows summary cards (total liquidity, volume, fees, pool wallet) and per-pool rows with live market data.
- **Builder Intelligence Dashboard**: Dedicated `/analytics` page refocused on builder characteristics, execution, traction and engagement. Builder-centric top summary cards (Total Builders, Avg BQI, Avg Predictive Score, Conversion Rate, Top Archetype, $SCOUT price). Eight tabs prioritized for builder intelligence: Builders (archetype pie/radar, scatter plot, credential depth, correlation matrix, score histogram), Rising Stars (Talent Radar high-potential builders), Scouting (pipeline funnel, status breakdown, score distribution), Hidden Potential (sortable/filterable tables by Predictive/BQI/Score), Portfolio (graduated builder tokens market data), Revenue (builder fee economics), Token Overview (consolidated $SCOUT price/volume/liquidity/comparative charts), Snapshots (longitudinal data capture stats). Default tab is Builders. Page: `client/src/pages/analytics.tsx`.
- **Builder Profile Page**: Public dedicated builder profile at `/builder/:id`. Aggregates builder identity, credentials (GitHub, onchain, Farcaster), Talent Radar assessment, Conviction Market stats, linked tokens with DexScreener market data, and snapshot growth trajectory charts. Public API: `GET /api/public/builders/:id/profile`. Navigation links from Conviction Market leaderboard builder names and Analytics Hidden Potential table. Page: `client/src/pages/builder-profile.tsx`.
- **Conviction Market**: In-app market-driven builder scoring system at `/market` (rebranded from Talent Prediction Market). Users lock SCOUT tokens on builders to signal confidence; collective behavior produces globally normalized 0-100 market scores. Builder code gate: only builders with a `builderCode` can be traded. 1% buy fee on locks credited to builder's SCOUT balance (`builder_{id}` account in `scout_balances`). `marketTransactions.builderFee` column tracks fee per transaction. Share-based accounting (price = total_SCOUT / total_shares). Lock SCOUT = buy shares at current price (minus 1% fee), unlock = sell shares at current price (no fee). Early backers profit if builder gains traction. Global normalization: builder's market score = their share of all SCOUT locked. Tables: `scout_balances`, `market_positions`, `builder_market_stats`, `market_score_history`, `market_transactions`. Service: `server/services/talent-market.ts`. API: `GET /api/market/balance`, `POST /api/market/claim`, `POST /api/market/lock`, `POST /api/market/unlock`, `GET /api/market/positions`, `GET /api/market/builder/:id`, `GET /api/market/leaderboard`, `GET /api/market/top-scouts`, `GET /api/market/overview`, `GET /api/market/history/:builderId`. Frontend: Market tab (builder cards with lock), Positions tab (portfolio P&L), Top Scouts tab (leaderboard), Ecosystem tab (heat map, SCOUT flow, divergence table, distribution chart). Users claim 1000 SCOUT initial balance. Admin can adjust balances.
- **Builder Snapshot Infrastructure**: Time-series snapshot system capturing daily longitudinal builder profile data. Table `builder_snapshots` stores periodic captures of credentials (GitHub contributions/stars/repos/crypto commits, onchain tx/contracts, Farcaster followers/casts), Talent Protocol score, rank, BQI, archetype, traction level, and human verification. Change detection via SHA-256 hash of credentials JSONB — only stores new rows when data changes. Service: `server/services/builder-snapshots.ts` runs on 24h interval via `setInterval`. API: `GET /api/builder-snapshots/stats`, `GET /api/builders/:id/snapshots`, `POST /api/builder-snapshots/capture` (manual trigger, admin-only). Analytics Snapshots tab shows coverage stats.
- **Talent Radar Predictive Model**: Enhanced predictive scoring engine analyzing builder trajectories over time. Computes a Radar Score (0-100) per builder using weighted combination of: current credential strength (30%), trajectory momentum from velocity/acceleration of key metrics (30%), early-signal pattern matching against successful builder baselines (25%), and activity consistency (15%). Includes confidence calibration (low/medium/high) based on snapshot history depth. Flags "high potential" builders scoring above configurable threshold (default 65). API: `GET /api/talent-radar` (batch rising stars), `GET /api/talent-radar/:builderId` (per-builder), `POST /api/talent-radar/recalculate` (admin batch recompute + snapshot). Service: `server/services/talentRadar.ts`. DB: `builder_snapshots` table stores periodic credential snapshots for trajectory analysis. Gracefully degrades to static analysis with low confidence when no snapshots exist.
- **Talent Radar LLM Explanations**: Natural-language AI explanations for high-potential builders. Table `radar_explanations` caches generated explanations keyed by builder ID + input hash (regenerates when underlying data changes). Service: `server/services/radar-explanation.ts` generates on-demand explanations via Grok API covering: why builder was flagged, strongest early signals, comparable builder patterns (anonymized stats), and next steps. API: `GET /api/builders/:id/radar-explanation` (generates on first request, serves cache after), `POST /api/builders/:id/radar-explanation/regenerate` (admin-only force refresh). Frontend: Hidden Potential table rows are expandable — click to load full Talent Radar assessment. Collapsed rows show a one-line AI summary. Admin "Regenerate" button available on expanded explanations.

### Fee Configuration
- **Swap Fee Rate**: 1% (0.01) matching Uniswap v4 pool fee tier.
- **Builder Share**: 57% of swap fees attributed to builders.

## External Dependencies

### Required Services
- **PostgreSQL**: Primary database.

### Key npm Packages
- **drizzle-orm**: ORM.
- **express**: Backend framework.
- **@tanstack/react-query**: Frontend server state management.
- **wouter**: Client-side routing.
- **zod**: Runtime schema validation.
- **Radix UI / shadcn/ui**: UI components.
- **Tailwind CSS**: CSS framework.
- **Vite / esbuild**: Bundling.
- **wagmi**: Web3 integration.
- **@coinbase/onchainkit**: Coinbase OnchainKit swap widget and token components.

### External API Integrations
- **X (Twitter) API**: Tweet searching, posting, user lookups.
- **Talent Protocol API**: Builder reputation scores and profile data.
- **GitHub API**: Public profile and repository data.
- **DexScreener API**: Token pair search, price, volume, liquidity data.
- **xAI Grok API**: Natural language chat interactions.
- **Bankr Agent API**: Wallet monitoring, natural language agent interaction.
- **Bankr Signals API**: Transaction-verified trading signal publishing (`https://bankrsignals.com/api`).
- **SelfClaw API**: AI agent registry and Proof of Contribution (PoC) scores.

### Post-Merge Setup
- **Script**: `scripts/post-merge.sh` — runs `npm install` and `drizzle-kit push` after task merges.
- **Timeout**: 180s

### Production Domain
- **URL**: `https://builderscout.ai`

### Bankr Agent Profile
- **Slug**: `builderscout` (at bankr.bot/agents/builderscout)
- **Status**: Approved
- **Profile Image**: `https://builderscout.ai/builderscout-agent.jpg`
- **Token**: $SCOUT (`0x8fe435d4f6900bbbe6b48431b91833f69beacba3`)