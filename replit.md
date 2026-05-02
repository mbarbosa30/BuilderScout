# BuilderScout – Builders Infrastructure DeFi Primitive

## Overview
BuilderScout is a DeFi primitive designed to identify, evaluate, and support builders by facilitating the launch of community-driven fair tokens on Base via @bankrbot. This platform generates an ongoing income stream for builders and their communities through trading fees, reflecting builder growth and engagement. The $SCOUT token functions as a builder index token, unifying all projects launched through the platform. The application is a full-stack TypeScript project with a React frontend, Express backend, and PostgreSQL database, featuring a dashboard organized into Scouting, Market, Intelligence, and System sections.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX
The application features a dark-first UI with a light/dark mode toggle, and a unified `PublicNav` top navigation bar across all public and builder pages. UI components are built using shadcn/ui on Radix UI primitives, styled with Tailwind CSS v4, and custom fonts. The builder portal lives at `/portal` (not `/`) and uses PublicNav + horizontal tab bar instead of a sidebar. The landing page (`/`) is accessible to all users including authenticated builders.

### Dashboard Component Architecture
The admin dashboard (`client/src/pages/dashboard.tsx`, ~1061 lines) is a thin orchestrator that imports extracted components from `client/src/components/dashboard/`:
- **shared.tsx**: Small reusable UI components (SkeletonRow, PriceChange, VestingStatusBadge, etc.)
- **wallet-button.tsx**: WalletButton (wagmi wallet connect/disconnect)
- **trade-dialog.tsx**: TradeDialog (builder code swap UI)
- **launch-token-dialog.tsx**: LaunchTokenDialog (Bankr token launch flow)
- **edit-scout-form.tsx**: EditScoutForm (inline scout editing)
- **add-project-form.tsx**: AddProjectForm (manual project creation)
- **graduated-card.tsx**: GraduatedCard, AddWinnerCard (graduated project management)
- **config-panel.tsx**: ConfigPanel, OnchainSection, BankrSignalsSection, UserManagement
- **token-dashboard.tsx**: TokenDashboard, MiniChart, RadarChart, DonutChart + data interfaces
- **intelligence-panel.tsx**: DiscoverBuildersPanel, BuilderReviewDialog, BuilderTractionDialog, BuilderCodeRegistrySection, BuilderCodeManageDialog, BuilderTokenManagement, BuilderActivityDialog
- **analytics-panel.tsx**: AnalyticsIntelligencePanel, HiddenPotentialRow + analytics interfaces
- **bankr-panel.tsx**: BankrAgentPanel (Bankr agent chat)
- **how-it-works.tsx**: HowItWorksPanel (onboarding/explainer)
- **Utilities**: `client/src/lib/dashboard-utils.ts` (timeAgo, formatTimestamp, useDebounce, formatUsd, etc.)

### Technical Implementations
The project is a full-stack TypeScript application.
- **Frontend**: React 18, Vite, Wouter for routing, TanStack React Query for server state management.
- **Backend**: Node.js with Express 5, providing a RESTful JSON API.
- **Database**: PostgreSQL, managed with Drizzle ORM and `drizzle-zod`.
- **Authentication**: Dual system with email/password for admins and SIWE wallet auth for builders, with session storage in PostgreSQL (`connect-pg-simple`). Requires `SESSION_SECRET` env var for session persistence across deploys. SIWE verification supports both EOA (ECDSA) and smart contract wallets (EIP-1271 via Base RPC). Email verification via Resend OTP (6-digit code, 10min expiry) required before claiming campaign SCOUT.
- **Security**: RBAC with `isAdmin` and `isBuilder` middleware, rate limiting on critical endpoints, and idempotency locks for token launches.
- **SEO & Discoverability**: Comprehensive SEO via `server/seo.ts` — dynamic `GET /sitemap.xml` (static routes + every builder where `walletVerified=true` OR `score >= 30`, with non-empty `displayName`; this `walletVerified || score-threshold` filter is the proxy for "claimed" since the schema has no literal `claimed` flag), per-builder OG/Twitter meta injection on `/builder/:id` and `/builders/:id` for crawler UAs (Twitterbot, facebookexternalhit, Discordbot, Slackbot, Telegrambot, LinkedInBot, Googlebot, Bingbot, Applebot, Warpcast, etc.) with canonical share URL `/builders/:id` (humans get a 301 redirect to the SPA route `/builder/:id`), plus static `robots.txt`, `llms.txt` (lists public read-only API endpoints — `GET /api/builders` was made public for LLM/agent access; same shape already exposed via `/api/market/leaderboard`), `.well-known/ai-plugin.json`, JSON-LD structured data. `registerSeoRoutes(app)` is wired in `server/index.ts` BEFORE serveStatic/setupVite so dynamic routes win over `express.static` and the SPA catch-all.
- **Onchain Integration**: Wagmi v2 with injected connector, focusing on the Base chain, supporting ERC-8021 Builder Codes.

### Feature Specifications
- **Builder Discovery & Evaluation**: Automated scouting via Grok AI and Talent Protocol, AI-powered deep reviews, and traction analysis across multiple platforms (GitHub, X, etc.).
- **Tokenization & Management**: Auto-generation of ERC-8021 Builder Codes, builder project management, and admin tools for token-builder linking.
- **Builder Portal**: Authenticated dashboard for builders with profile management, project overview (with auto-fetched URL metadata and integrated earnings), AI advisor, and activity analytics. Project URL enrichment auto-fetches OG tags and GitHub API data (description, stars, tech stack) when projects are created/updated.
- **Performance & Analytics**: Builder Leaderboard, Builder Quality Index (BQI) with archetype classification, Builder Pipeline Status, and Intelligence Dashboard with flat single-level navigation (Discover, Builders, Rising Stars, Scouting, Hidden Potential, Revenue, Snapshots, Methodology).
- **Financial & Market Features**: Earnings tab with fee analytics, Global Pool Conviction Market with single SCOUT pool and per-builder conviction units (score-ratio-based pricing, zero-sum rebalancing where early backers of improving builders profit), composite scoring (55% conviction unit share + 45% Builder Intelligence Score blending BQI, TalentRadar, Talent Protocol score, and snapshot growth), Platform Pools Monitoring for tracking Uniswap v4 LP positions, real SCOUT token deposits/withdrawals (ERC20 transfer to pool wallet → onchain verification via Alchemy RPC → internal balance credit; automated withdrawal processing via pool wallet private key signing ERC20 transfers), SCOUT Backing Budget Campaign (100K SCOUT per user with Talent Protocol profile, tracked via `campaign_balance` column, linear vesting at 10K/month over 10 months — unvested portion can be locked on builders but not withdrawn, vested portion becomes fully withdrawable), inline lock/unlock dialogs on builder profiles and builder portal, admin conviction market section in Market tab, and dynamic holdings boost (reference scales with builder's totalScoutLocked, floor 1000).
- **Growth & Prediction**: Builder Snapshot Infrastructure for longitudinal data, and a Talent Radar Predictive Model for identifying high-potential builders with AI-powered explanations.

### Fee Configuration
- **Lock Fee**: 1% builder fee on lock (paid to the builder).
- **Unlock Fee**: 1% burn on unlock (deflationary).
- **Global Pool**: All SCOUT in one pool; conviction units per builder priced by normalizedScore ratio.
- **Zero-Sum**: Score changes redistribute pool value — improving builders gain, declining builders lose.

### Daily Fee Distribution
Automated daily SCOUT/WETH co-founder split via `server/services/fee-distribution.ts`. Scheduler ticks every 10min and at the configured UTC hour (default 12) runs: (1) Bankr prompt to claim all SCOUT/WETH trading fees into the fee wallet (`0x3fE8...95D2`), (2) 50/50 split transfer to Co-Founder A, (3) 50/50 split transfer to Co-Founder B. Each step persists to `fee_distribution_runs` table for idempotent resume on partial failure. Admin endpoints `POST /api/admin/fee-distribution/run` (manual trigger / resume) and `GET /api/admin/fee-distribution/runs` (history). Admin UI in System → Settings → Fees subsection with "Run now" + last-30-runs table with BaseScan tx links. Env vars: `FEE_RECIPIENT_A`, `FEE_RECIPIENT_B`, `FEE_DIST_HOUR_UTC` (default 12), `FEE_DIST_DUST_SCOUT` (default 1), `FEE_DIST_DUST_WETH` (default 0.0001). Skipped if `BANKR_API_KEY` is not set.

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
- **Bankr Signals API**: Transaction-verified trading signal publishing.
- **SelfClaw API**: AI agent registry and Proof of Contribution (PoC) scores.

## BuilderScout MiniApp (`builderscout-mini/`)
A standalone Next.js Base MiniApp (mobile-first, runs in Warpcast/Farcaster) that acts as a thin client over the existing BuilderScout API. Features: Builder Leaderboard, Lock/Unlock SCOUT, My Positions, SCOUT Swap (Uniswap deep link). Uses Next.js 15+, OnchainKit, Wagmi, Tailwind v4, React Query, SIWE auth. Deployed separately — needs `NEXT_PUBLIC_API_URL` set to the BuilderScout API domain, and the API needs `CORS_ORIGINS` env var to include the MiniApp's origin.