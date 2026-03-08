# BuilderScout – Builders Infrastructure DeFi Primitive

## Overview

BuilderScout aims to empower builders by identifying talent on X, evaluating their potential, and facilitating the launch of community-driven fair tokens on Base via @bankrbot. This system generates an ongoing income stream for builders and their communities through trading fees. The platform dynamically reflects builder growth and engagement. The $SCOUT token acts as a builder index token, unifying all projects launched through the platform.

The application is a full-stack TypeScript project, comprising a React frontend and an Express backend, with PostgreSQL for data persistence. It features a dashboard with a collapsible sidebar, organizing content into key areas such as Scouting (Scout Feed, Chat), Market ($SCOUT, Launches, Graduated), Intelligence (Discover, Decision Log), and System (Settings, Bankr Agent, How It Works).

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX
The dashboard employs a dark-first UI with a light/dark mode toggle. It utilizes a collapsible sidebar navigation that is fixed on larger screens and overlays on mobile. All core functionalities are integrated into a single-page dashboard with tab-based navigation. UI components are built using shadcn/ui on Radix UI primitives, styled with Tailwind CSS v4, and custom fonts.

### Technical Implementations
The project is a full-stack TypeScript application.
- **Frontend**: Developed with React 18, Vite for bundling, Wouter for routing, and TanStack React Query for server state management.
- **Backend**: Node.js with Express 5, providing a RESTful JSON API.
- **Database**: PostgreSQL is the primary data store, managed with Drizzle ORM and `drizzle-zod` for schema validation. A shared schema ensures type safety.
- **Authentication**: Dual auth system — email/password for admins, SIWE (Sign-In With Ethereum) wallet auth for builders. Session storage in PostgreSQL. Nonce-based verification with 5-minute TTL using viem's `verifyMessage`. ERC-4361 compliant message format (includes domain, URI, chain ID, version). Domain validation enforced server-side. Rate limited (10 req/min on auth, 20 req/min on AI). Auto-correlates with Talent Protocol on first wallet login. Multi-wallet deduplication: if a new wallet resolves to the same Talent `talentId` as an existing builder, the system links to the existing builder record instead of creating a duplicate.
- **Security**: Rate limiting via express-rate-limit on auth and AI endpoints. Destructive builder operations (clear, delete) require isAdmin. Token launch has DB-failure safety net (returns token address even if DB update fails). Upserts use PostgreSQL ON CONFLICT for atomicity.
- **Onchain Integration**: Leverages Wagmi v2 with injected connector (auto-detects MetaMask, Coinbase Wallet, Brave), focusing on the Base chain, supporting ERC-8021 Builder Codes.

### Feature Specifications
- **Automated Scouting**: A background service identifies and scores X tweets using Grok AI, enriches data with Talent Protocol scores, and adds qualifying projects to a feed.
- **AI Deep Review**: Conducts comprehensive builder analysis using Grok AI, integrating data from X and GitHub.
- **Traction Analysis**: Assesses builder project traction by analyzing GitHub repositories, X social buzz, Hacker News mentions, Tranco traffic, npm downloads, and Wayback Machine presence.
- **Auto-Generated ERC-8021 Builder Codes**: Each builder automatically receives a unique `bc_` code on signup (derived from wallet address), but only when a Talent Protocol profile is found. Wallet-only builders do not receive codes. Codes are stored in `builders` and `winners` tables. When a token is traded, the system looks up the builder behind that token and uses their specific code for attribution, falling back to the global code. Builders can link their code to a different wallet via `PATCH /api/builder/builder-code` — the `codeWallet` column tracks which wallet the code is derived from.
- **Builder Projects Management**: Builders can create projects, link existing token addresses, or launch new tokens via Bankr Partner API with simulation preview. Table: `builder_projects` with status flow: draft → launched → live.
- **AI Builder Advisor**: Grok-powered AI guidance endpoint that uses builder profile context (score, credentials, projects) to provide personalized actionable advice. Conversation history is persisted in the `advisor_messages` table per builder, loaded on mount, and the last 20 messages are sent to the LLM for context continuity.
- **Builder Settings**: JSON-based settings stored in `builders.settings` column. Controls: profile visibility (public/private), feed notifications, display score publicly.
- **Builder Social Feed**: Builders can post updates, like posts, and comment on each other's posts. Tables: `builder_posts`, `post_likes` (unique per post+builder), `post_comments`. Feed shows posts with author info, like/comment counts, and interaction buttons.
- **Builder Portal**: Authenticated builder-facing page at `/` with collapsible sidebar navigation (Profile, Projects, Earnings, Feed, Builders, AI Advisor, Bankr Agent, Notifications, Settings). Profile tab shows: profile card, builder code, Talent credentials, token stats with 7-day sparkline chart, builder pipeline progress (Joined → Verified → Scored → Launched → Graduated), compact fee summary with link to Earnings tab, and activity analytics (posts, likes, comments, projects).
- **Landing Page Traction Section**: Public stats section on landing page showing platform metrics (Builders Tracked, Builder Codes, Tokens Launched, Verified Agents) via `GET /api/public/stats` (no auth, 5-min cache). Positioned between $SCOUT metrics and How It Works.
- **Builder Leaderboard**: Sidebar tab with three sections: (1) **Top Builders** — top 50 ranked by BuilderScout composite score (talentRank 40% + bestAgentPoC 20% + trust 10% + tokenScore 20% + socialScore 10%), showing rank, avatar, name, composite score, talent rank, agent count with best PoC grade, token count, role, tags, human checkmark, wallet verified badge. Shows top 10 by default with "View More" button. Talent component uses log-scale rank conversion (`100 - log10(rank) * 25`). Trust = humanCheckmark (6pts) + walletVerified (4pts). Token uses log-scale volume normalization. Social includes posts (40%), likes received (30%), comments received (30%). Score breakdown returned per builder; (2) **Top Agents** — top 10 verified AI agents by SelfClaw PoC totalScore, showing agent name, builder name, grade, score, rank; (3) **Top Tokens** — top 10 builder tokens by 24h volume from token_snapshots, showing symbol, address, builder, price, volume, liquidity, 24h change. All sections respect profile visibility settings.
- **Notification Center**: Sidebar tab with unread badge. Auto-generates notifications when someone likes or comments on a builder's posts. Supports mark-all-read. Table: `builder_notifications` (id, builderId, type, message, relatedPostId, read, createdAt). Refetches every 30s.
- **Earnings Tab**: Dedicated sidebar tab with full fee analytics dashboard. Includes: 4 summary cards (Daily Fees, 7-Day Total, 30-Day Total, 30-Day Projection with trend indicator), daily fee revenue area chart (30d), daily trading volume area chart (30d), per-token breakdown with address links/sparklines/daily averages, token market data section (price, volume, liquidity, 24h change from DexScreener), and fee economics explainer. Profile tab shows a compact 2-card summary linking to this tab. Data sourced from hourly `token_snapshots` via `GET /api/builder/fee-history`. Fee calculation: volume × 1% swap fee × 57% builder share. Projection based on 7-day average × 30.
- **Builder Pipeline Status**: Visual step indicator showing builder's progress through the lifecycle: Joined, Verified (wallet), Scored (Talent), Launched (token deployed), Graduated (in winners table).
- **Token Performance Chart**: SVG sparkline chart showing 7-day price trend for builder's token, rendered inline with green/red coloring based on trend direction.
- **Builder Analytics**: Activity stats card showing total posts, likes received, comments received, and project count.
- **Builder Wallet Verification**: Builders can connect their wallet and sign a message to verify ownership. The backend uses `viem.verifyMessage` to validate signatures. On verification, the system auto-correlates with Talent Protocol by wallet lookup (`getProfile(wallet, "wallet")`), pulling updated scores and credentials.
- **Builder Code Registry Dashboard**: Shows summary stats (codes registered, wallets verified, Talent-linked) and a per-builder list with code, verification status, Talent score, and human checkmark.
- **Per-Token Builder Code Attribution**: The `TradeDialog` fetches builder-specific codes via `GET /api/token/:address/builder-code` and uses them for ERC-8021 `dataSuffix` attribution, showing which builder benefits from each trade.
- **Coinbase Token Manager Integration**: Tracks the lifecycle of launched tokens, including vesting and airdrop statuses, and links to the Coinbase Token Manager for enterprise operations.
- **Bankr Agent API Integration**: Connects to the Bankr Agent API for wallet information, token balances, and natural language interaction with the Bankr AI agent. Builder portal has a dedicated "Bankr Agent" sidebar tab with: builder-specific identity display (X handle, wallet, builder code), launched tokens list, natural language chat with polling-based responses (contextualized via builder's X handle — "my" commands auto-resolve to @handle), quick action buttons, fee economics breakdown, and setup guide for incomplete profiles. Chat requires X handle linked. Token discovery aggregates from three sources: `builder_projects` (by builderId), `scouts`/`winners` (by X handle match), and **Bankr API** (async prompt asking for tokens where the builder's X handle is fee recipient or deployer, with 5-min in-memory cache). Sync button triggers Bankr API lookup and persists discovered tokens to `builder_projects` (source: "bankr"). Auto-syncs on first Bankr tab visit when no tokens exist. Routes: `/api/builder/bankr/*`.
- **Bankr Partner API Integration**: Enables programmatic token launches, including simulation previews, and updates scout entries upon successful deployment.
- **Project Token Data**: Project cards with linked token addresses display inline market data (price, 24h volume, liquidity, 24h change) fetched from DexScreener, with auto-refresh every 60s and direct links to DexScreener.

### Fee Configuration
- **Swap Fee Rate**: 1% (0.01) matching the actual Uniswap v4 pool fee tier for all SCOUT pairs.
- **Builder Share**: 57% of swap fees attributed to builders.

## External Dependencies

### Required Services
- **PostgreSQL**: Primary database.

### Key npm Packages
- **drizzle-orm**: ORM for database interactions.
- **express**: Backend web framework.
- **@tanstack/react-query**: Frontend server state management.
- **wouter**: Client-side routing.
- **zod**: Runtime schema validation.
- **Radix UI / shadcn/ui**: UI component libraries.
- **Tailwind CSS**: Utility-first CSS framework.
- **Vite / esbuild**: Bundling tools.
- **wagmi**: Web3 integration.

### External API Integrations
- **X (Twitter) API**: For searching tweets, posting replies, and user lookups.
- **Talent Protocol API**: Provides builder reputation scores and profile data.
- **GitHub API**: Accesses public profile and repository data for builder credibility.
- **DexScreener API**: Offers token pair search, price, volume, and liquidity data for the Base chain.
- **xAI Grok API**: Powers natural language chat interactions.
- **Bankr Agent API**: For wallet monitoring and natural language agent interaction.
- **SelfClaw API**: AI agent registry and Proof of Contribution (PoC) scores. Public API (no key needed). Lookups by wallet address via `/v1/lookup/:identifier`. Service: `server/services/selfclaw.ts` with 30-minute in-memory cache. Data persisted to `builders.selfclaw_agents` jsonb column; synced on wallet sign-in and via "Sync" button (alongside Talent Protocol). Builder profile shows agent cards with PoC score breakdown (verification, commerce, reputation, build, social, referral). Leaderboard shows agent count badge per builder from DB.

### Production Domain
- **URL**: `https://builderscout.ai`

### Bankr Agent Profile
- **Slug**: `builderscout` (at bankr.bot/agents/builderscout)
- **Status**: Approved
- **Profile Image**: `https://builderscout.ai/builderscout-agent.jpg` (served from `client/public/`)
- **Token**: $SCOUT (`0x8fe435d4f6900bbbe6b48431b91833f69beacba3`)

### Installed Agent Skills (`.agents/skills/`)
49 skills installed from 4 repositories:
- **Bankr (15)**: bankr, bankr-signals, base, botchan, clanker, endaoment, ens-primary-name, erc-8004, neynar, onchainkit, qrcoin, siwa, veil, yoink, zapper
- **Uniswap (5)**: uniswap-trading, uniswap-hooks, uniswap-viem, uniswap-cca, uniswap-driver
- **Base (5)**: base-account, base-deploy, base-minikit, base-network, base-node
- **EthSkills (24)**: ethskills-overview, ethskills-addresses, ethskills-audit, ethskills-building-blocks, ethskills-concepts, ethskills-contracts, ethskills-defi, ethskills-frontend-playbook, ethskills-frontend-ux, ethskills-gas, ethskills-indexing, ethskills-l2, ethskills-l2s, ethskills-layer2, ethskills-openclaw-skill, ethskills-orchestration, ethskills-qa, ethskills-security, ethskills-ship, ethskills-standards, ethskills-testing, ethskills-tools, ethskills-wallets, ethskills-why