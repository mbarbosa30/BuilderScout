# BuilderScout – Builders Infrastructure DeFi Primitive

## Overview

BuilderScout helps builders achieve self-sustainability by discovering talent on X, evaluating their potential, and launching community-driven fair tokens on Base via @bankrbot. Trading fees from these tokens provide an ongoing income stream for builders and their communities. The platform allows the market to react in real-time to builder growth and engagement. The $SCOUT token serves as a builder index token, tying together all graduated projects.

The application is a full-stack TypeScript project featuring a React frontend and an Express backend, utilizing PostgreSQL for data storage. The dashboard includes a collapsible sidebar navigation and organizes content into sections such as Scouting (Scout Feed, Chat), Market ($SCOUT, Launches, Graduated), Intelligence (Discover, Decision Log), and System (Settings, Bankr Agent, How It Works). Key actions like "Scan Now" and "Add Project" are integrated within the Scout Feed.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX
The application dashboard features a dark-first UI, suitable for the crypto/agent aesthetic, with a light/dark mode toggle. It uses a **collapsible sidebar navigation** (fixed on lg+ screens, overlay on mobile) and a single-page dashboard with tab-based navigation for all core functionalities. UI components are built with shadcn/ui on Radix UI primitives, styled using Tailwind CSS v4 with custom fonts (Geist / Geist Mono).

### Technical Implementations
The project is a full-stack TypeScript application.
- **Frontend**: React 18, bundled with Vite, uses Wouter for routing, and TanStack React Query for server state management. Local React state handles UI.
- **Backend**: Node.js with Express 5, using a RESTful JSON API (`/api/` prefix). Development uses Vite dev server with HMR, while production builds client assets to `dist/public/` and bundles the server to `dist/index.cjs` with esbuild.
- **Database**: PostgreSQL is the primary database, utilizing Drizzle ORM with `drizzle-zod` for schema validation. A shared schema (`shared/schema.ts`) ensures type safety across the stack. Database tables include `scouts`, `winners`, `messages`, `history_logs`, `config`, `builders`, `builder_reviews`, and `token_snapshots`.
- **Authentication**: Custom email/password authentication with bcrypt hashing, using `connect-pg-simple` for session storage in PostgreSQL. The first registered user becomes an admin, and subsequent public registration is closed. Admins can manage users via dedicated API endpoints and a UI in the Settings tab.
- **Onchain Integration**: Utilizes Wagmi v2 with injected and Coinbase Wallet connectors, focused on the Base chain. It supports ERC-8021 Builder Codes and integrates wallet connection and attribution status into the UI.

### Feature Specifications
- **Automated Scouting**: A background service searches X, scores tweets using Grok AI, enriches data with Talent Protocol scores, and adds qualifying projects to the feed. It supports configurable frequency, manual scans, and tracks accounts followed by @BuilderScout.
- **AI Deep Review**: Integrates X tweets and GitHub data for comprehensive builder analysis using Grok AI.
- **Traction Analysis**: Evaluates builder project traction by analyzing GitHub repos (activity, community health), X social buzz, Hacker News mentions, Tranco traffic, npm downloads, and Wayback Machine presence.
- **Coinbase Token Manager Integration**: The Graduated tab tracks token lifecycle post-launch — vesting status (pending → submitted → active → completed), airdrop status (none → planned → distributed), and links to Coinbase Token Manager (tokenmanager.coinbase.com) for enterprise token operations. The `winners` table stores tokenAddress, volumeAtGraduation, vestingStatus, airdropStatus, tokenManagerUrl, and graduatedAt fields. A dedicated API endpoint (`PATCH /api/winners/:id/token-manager`) manages status transitions.
- **Bankr Agent API Integration**: The Bankr Agent tab (`server/services/bankr.ts`) connects to the Bankr Agent API (`https://api.bankr.bot`) using the `BANKR_API_KEY` secret. It provides wallet info, token balances, and a natural language prompt interface to interact with the Bankr AI agent (check prices, view launched tokens, query fees). API routes: `GET /api/bankr/status`, `GET /api/bankr/info`, `GET /api/bankr/balances`, `POST /api/bankr/prompt`, `GET /api/bankr/job/:jobId`.
- **Bankr Partner API Integration**: Programmatic token launches via `BANKR_PARTNER_KEY` secret using `POST /token-launches/deploy` with `X-Partner-Key` header. Deploy wallet: `0xe5bc104d05c99799dc18e896dd1e444070faa2c7`, Fee wallet: `0x3fe8269bb22ea3901dfe4db18b241a87807f95d2`, 50% partner fee split. Env vars: `BANKR_DEPLOY_WALLET`, `BANKR_FEE_WALLET`, `BANKR_FEE_SPLIT`. API routes: `GET /api/bankr/partner-status`, `POST /api/bankr/simulate`, `POST /api/bankr/deploy`. The "Launch Token" dialog in the Scout Feed allows deploying tokens with simulation preview. On success, the scout entry is updated with the token address and the action is logged to history.

## External Dependencies

### Required Services
- **PostgreSQL**: Primary database.

### Key npm Packages
- **drizzle-orm**: ORM for database interactions.
- **express**: Backend web framework.
- **@tanstack/react-query**: Frontend state management.
- **wouter**: Lightweight client-side router.
- **zod**: Runtime schema validation.
- **Radix UI / shadcn/ui**: UI component primitives and library.
- **Tailwind CSS**: Utility-first CSS framework.
- **Vite / esbuild**: Frontend and backend bundling tools.
- **wagmi**: Web3 integration for wallet connection.

### External API Integrations
- **X (Twitter) API**: Used for searching tweets, posting replies, sending DMs, and user lookups.
- **Talent Protocol API**: Provides builder reputation scores, profile lookups, identity searches, and on-chain event timelines.
- **GitHub API**: Accesses public profile and repository data for builder credibility scoring.
- **DexScreener API**: Offers token pair search, price, volume, and liquidity data, specifically for the Base chain.
- **xAI Grok API**: Powers natural language chat interactions with the agent, using the `grok-4-1-fast` model.
- **Bankr Agent API**: Wallet monitoring, token balances, and natural language agent interaction via `BANKR_API_KEY`. X reply to @bankrbot remains the primary token launch method.

### $SCOUT Token Analytics
- **Token Address**: `0x8fe435d4f6900bbbe6b48431b91833f69beacba3` (env: `SCOUT_TOKEN_ADDRESS`)
- **Pool Wallet**: `0x3fe8269bb22ea3901dfe4db18b241a87807f95d2` (env: `SCOUT_POOL_WALLET`)
- **Landing Page**: Live $SCOUT metrics section (price, volume, liquidity, market cap, 24h change) fetched from public `GET /api/scout-token/summary` endpoint, refreshes every 60s. "Analytics →" link navigates to `/scout`.
- **Public Analytics Page**: Standalone page at `/scout` (`client/src/pages/scout.tsx`) accessible without login. Shows the full $SCOUT analytics panel with all metrics, charts, health indicators, and valuations. Registered as a public route in `App.tsx`.
- **Dashboard Tab**: "$SCOUT" tab in the Market section with:
  - Real-time price, market cap, FDV, volume, liquidity from DexScreener
  - Price momentum (1h, 6h, 24h changes) and transaction activity (buy/sell counts)
  - Historical price and volume charts from stored snapshots (SVG line charts)
  - Pool breakdown showing all SCOUT pairs with individual stats
  - Portfolio exposure showing graduated builder tokens with correlation indicator
  - **Pool Filtering**: Pools with <$500 liquidity are filtered out across all endpoints (`MIN_POOL_LIQUIDITY = 500` in `getScoutBasePairs()`)
  - **Health Metrics**: Liquidity depth (liq/mcap), trading velocity (vol/liq), buy/sell pressure gauge, HHI pool concentration with concentration risk label (diversified/concentrated/critical). Fair launch context labels on qualifying metrics (e.g., "Strong organic backing", "Community-driven, not speculative")
  - **Technical Indicators**: VWAP with above/below signal, rolling volatility, builder beta (covariance-based)
  - **Pool Breakdown**: Each pool row shows APY badge (green >100%, amber 50-100%, muted <50%) derived from capitalEfficiency
  - **Pool Dominance**: Stacked bar chart with per-pool liquidity, volume, and share; aggregate breakdown by quote asset (WETH/TALENT/SELFCLAW)
  - **Partner Token Analytics**: Per non-WETH pool cards showing partner token price, 24h change, liquidity, volume, pool/volume share, buy/sell counts, price impact estimates ($100/$1K), and correlation direction to SCOUT
  - **Fair Launch Health**: SVG radar/spider chart scoring 6 dimensions (0-100): Liquidity Depth, Fee Generation, Distribution, Price Stability, Holder Conviction, Organic Growth. Benchmark dashed polygon for comparison. Overall score in center with grade (strong/developing/early)
  - **Treasury Composition**: SVG donut chart with interactive hover showing pool allocation, value, and APY%. Center displays total treasury value. Legend with per-pool breakdown
  - **Partner Token Exposure**: Per-partner weight, correlation, and 2x/5x/10x growth impact scenarios on pool value
  - **Pool Fee Breakdown**: Per-pool daily/annual fee generation and fee share percentages
  - **Valuations**: NAV (portfolio value + premium/discount), fee yield (annualized from 1.2% swap fee) with fair launch context label, NVT ratio with signal (undervalued/fair/overvalued), volume projections (2x/5x/10x), builder growth model (value per builder × projected count), liquidity coverage ratio with fair launch context
  - **Platform Metrics**: Revenue per builder, liquidity per builder, fair launch premium (MC exceeds liquidity backing percentage). Shows "Awaiting first graduation" when no graduated builders
  - **Advanced Projections**: Liquidity growth targets ($0.5M/$1M/$5M) with implied MC and annual fees; diversified MC estimate (equal volume distribution scenario)
- **Token Snapshots**: Background service (`server/services/token-snapshots.ts`) captures hourly snapshots of SCOUT and portfolio token data (price, volume, liquidity, market cap) into `token_snapshots` table for historical charts and analytics.
- **API Routes**:
  - `GET /api/scout-token` (public) — full SCOUT data with all pairs
  - `GET /api/scout-token/summary` (public) — lightweight price/volume/liquidity summary
  - `GET /api/scout-token/analytics` (public) — health metrics, HHI, pool dominance with capital efficiency per pool, partner token analytics, quote asset aggregation, concentration risk
  - `GET /api/scout-token/analytics/historical` (public) — VWAP, volatility, builder beta, RSI-14, Sharpe ratio, max drawdown, token velocity
  - `GET /api/scout-token/valuations` (public) — treasury composition (partner pools only, excludes WETH/ETH/stablecoins), partner exposure with impact scenarios, NAV, pool-level fee yield, NVT ratio, platform metrics, advanced liquidity projections
  - `GET /api/scout-token/fair-launch-score` (public) — multi-dimensional fair launch health scoring (6 axes: liquidity depth, fee generation, distribution, price stability, holder conviction, organic growth) with overall score and grade
  - `GET /api/scout-token/portfolio` (public) — graduated tokens with correlation
  - `GET /api/scout-token/history?days=N` (public) — historical snapshots, liquidity flow deltas, Bollinger Bands (20-period SMA ± 2σ)
  - `GET /api/scout-token/portfolio-history?days=N` (public) — portfolio snapshots
- **Pair Normalization**: All DexScreener pairs are normalized in `getScoutBasePairs()` so SCOUT is always `baseToken`. For pairs where SCOUT is the quoteToken (e.g., TALENT/SCOUT), the function swaps tokens, derives SCOUT's USD price, inverts priceNative, and negates priceChange values.
- **Enhanced Charts**: MiniChart component features SVG gradient fill (green/red based on trend), hover tooltips with value/date, min/max labels, and optional Bollinger Bands overlay. Liquidity Flow chart shows inflow/outflow as bar chart with green (positive) and red (negative) deltas.