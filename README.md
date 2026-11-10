# BuilderScout

[![Base](https://img.shields.io/badge/Chain-Base-0052FF?logo=coinbase)](https://base.org)
[![Uniswap](https://img.shields.io/badge/Swaps-Uniswap-FF007A?logo=uniswap)](https://uniswap.org)
[![Bankr](https://img.shields.io/badge/Agent-Bankr-000000)](https://bankr.bot)
[![ERC-8021](https://img.shields.io/badge/Attribution-ERC--8021-627EEA)](https://eips.ethereum.org/EIPS/eip-8021)
[![ERC-8004](https://img.shields.io/badge/Identity-ERC--8004-627EEA)](https://eips.ethereum.org/EIPS/eip-8004)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Synthesis Hackathon](https://img.shields.io/badge/Synthesis-Hackathon-blueviolet)](https://synthesis.devfolio.co/projects/builderscout-a203)

**Intelligence for discovering builder potential.**

BuilderScout helps people look beyond follower counts: inspect the work, progress, and public signals behind emerging builders, and understand what the evidence does—and does not—say. BQI is a weighted score; Talent Radar is a relative ranking. Neither is a calibrated probability of success.

**[Explore BuilderScout](https://builderscout.ai)** | **[API & Models](https://builderscout.ai/developers)** | **[SCOUT Networks](https://builderscout.ai/migration)** | **[Synthesis Hackathon Submission](https://synthesis.devfolio.co/projects/builderscout-a203)**

### Current product and token identities

- Public builder profiles and intelligence can be explored without a wallet. Talent Protocol is optional for signup and login.
- The public Corpus API and read-only MCP are live. The Developers page is the source of truth for current data readiness, model behavior, and evaluation limits.
- Project-provided **SCOUT deployments:** Solana mint `2WrhezpS8GYymUgpoRibvGzHURkXEE8PbGnfqjwghray`; Base contract `0xB1A47e3762315fE8A78088d6302c73FE55489cfD`; Celo contract `0x26cBA79b7A4384Ea3a422d737047cE1543c6d86F`.
- BuilderScout's current Base conviction market, balances, deposits, withdrawals, rewards, and swap use a separate existing Base contract: `0x8fe435d4f6900bbbe6b48431b91833f69beacba3` (18 decimals). The project-provided Base deployment is a distinct 6-decimal contract; the app's transaction target and historical records have not been redirected.
- The app lists the Solana and Celo deployments for identification; it does not provide market transactions, balance aggregation, or bridging on those chains. A contract address alone does not prove shared supply, value, liquidity, or migration.
- Earlier project materials described a holder transition, but its current status and eligibility are not verified here. Do not treat archived transition details as active deposit or claim instructions.
- Campaign credits, market positions, wallet balances, SCOUT deployments, and ZENO are distinct. SCOUT is not interchangeable with ZENO.

The implementation notes below include Base-market mechanics and integration details. They describe Base-specific behavior and do not imply equivalent features on Solana or Celo.

### Historical project snapshot

| Metric | Value |
|--------|-------|
| **Hackathon Tracks** | 5 (Bankr, Uniswap, Base, ERC-8004, Open) |
| **API Integrations** | 8 (Bankr, Uniswap, Talent Protocol, xAI Grok, X, GitHub, DexScreener, Alchemy) |
| **Builder Tasks** | 140+ human-agent collaboration tasks |
| **On-chain Proofs** | ERC-8004 identity + self-custody transfer on Base Mainnet |
| **Campaign** | BuilderScout account credits; not on-chain SCOUT or an automatic migration claim |

---

## Quick Judge Path (2 minutes)

1. **Live app:** [builderscout.ai](https://builderscout.ai) — builder intelligence, public profiles, and the Base conviction market
2. **Data and models:** [Developers](https://builderscout.ai/developers) — corpus API, read-only MCP, model registry, evaluation and limitations
3. **SCOUT identities:** [Networks page](https://builderscout.ai/migration) — project-provided Solana, Base, and Celo addresses, plus the separate Base market contract
4. **Legacy integrations:** `server/services/bankr.ts`, `server/services/uniswap-swap.ts`, and `server/services/inference-tracker.ts` document previous Base-market and integration work; they do not establish a live self-funding claim.

---

## How BuilderScout Works

BuilderScout collects and serves available public evidence about builders, including dated observations where source history exists. BQI is weighted multi-signal scoring; Talent Radar is a relative ranking. Model-generated explanations are separate from the underlying observations. The current active scores are not future-outcome probabilities; see [API & Models](https://builderscout.ai/developers) for model lineage, evaluation, data readiness, and research-only candidates.

```
Public source observations + timestamps
                 |
                 v
       Builder profile evidence
          /             \
         v               v
  BQI weighted score   Talent Radar ranking
        (not a probability; not market activity)
                 |
                 v
   Public Corpus API + read-only MCP

Current participation: BuilderScout Base market contract
SCOUT deployments: Solana, Base, and Celo (chain-specific; no in-app bridge)
```

---

## Bankr Integrations

The codebase includes Bankr integrations for token deployment, agent chat, and signal publishing. Their presence does not guarantee current service availability, recurring revenue, or a self-funding platform.

### Partner API — Token Deployment

Programmatic token launches on Base with configurable fee recipients and partner fee splits.

```
POST /token-launches/deploy
├── tokenName, tokenSymbol, description
├── feeRecipient: { type: "x", value: "@builderhandle" }
└── Partner fee split: 50% of partner share → platform revenue
```

Token launches and swap-fee revenue depend on separate services, market activity, and current configuration. No ongoing revenue amount or coverage of AI inference costs is guaranteed.

**Files:** `server/services/bankr.ts` — `deployToken()`, `simulateToken()`

### LLM Gateway — Agent Chat

Natural language interface to the Bankr agent for wallet monitoring, balance queries, token lookups, and on-chain operations.

```
POST /agent/prompt   → Submit command
GET  /agent/job/:id  → Poll for response
GET  /agent/user-info → Wallet & social data
GET  /agent/balances  → Token balances across chains
```

The agent chat is exposed in the admin dashboard and builder portal, allowing both operators and builders to interact with the Bankr agent directly.

**Files:** `server/services/bankr.ts` — `submitPrompt()`, `getJobStatus()`, `getUserInfo()`, `getBalances()`

### Bankr Signals — Verified Trade Publishing

When a new token is launched, BuilderScout automatically publishes a verified LONG signal to [bankrsignals.com](https://bankrsignals.com).

```
1. Register as signal provider (cryptographic signature via /agent/sign)
2. On each token launch:
   - Sign signal message with agent wallet
   - Publish LONG signal with tx hash proof
   - Signal includes token address, reasoning, and tags
```

All signals are transaction-verified — the tx hash proves the trade actually happened on-chain.

**Files:** `server/services/bankr-signals.ts` — `registerProvider()`, `publishLaunchSignal()`, `signMessage()`

### Historical Revenue Model (Not a Current Guarantee)

```
Token Launch (Bankr Partner API)
    └── Trading fees generated
        └── Fee split: Creator / Bankr / Partner / Ecosystem / Protocol
            └── Partner share (50%) → BuilderScout platform
                └── Covers AI inference costs
                    └── xAI Grok: scouting, reviews, traction analysis
                        └── Every call tracked with token usage + USD cost
```

The inference tracker (`server/services/inference-tracker.ts`) logs every AI call with model, token count, and estimated cost. The economics summary shows total inference spend vs. fee revenue.

---

## Uniswap Integration

BuilderScout integrates the Uniswap Trading API for programmatic swap execution on Base, with full ERC-8021 builder code attribution.

### Trading API — Swap Quotes

Server-side quote fetching from Uniswap's Trading API, targeting the Universal Router on Base.

```typescript
const quote = await getSwapQuote({
  tokenIn: "ETH",
  tokenOut: "0x...",        // builder token address
  amount: "1000000000000000", // wei
  type: "EXACT_INPUT",
  recipient: "0x...",
  builderCode: "bc_...",    // ERC-8021 attribution
});
// Returns: calldata, value, to (Universal Router), gasEstimate
```

**Universal Router:** `0x2626664c2603336E57B271c5C0b26F421741e481` (Base)

**Files:** `server/services/uniswap-swap.ts` — `getSwapQuote()`

### ERC-8021 Builder Code Attribution

Every swap executed through BuilderScout includes on-chain attribution via the ERC-8021 standard. The builder code is appended as a data suffix to the Universal Router calldata.

```typescript
import { Attribution } from "ox/erc8021";

const suffix = Attribution.toDataSuffix({ codes: [builderCode] });
calldata = calldata + suffix.slice(2); // append to Universal Router calldata
```

**Code resolution hierarchy:**
1. Builder-specific code (assigned to the token's builder)
2. Global platform builder code (configured in admin settings)
3. No attribution (fallback)

Builder codes are stored in the `builders` and `winners` tables and can be managed by admins or builders themselves.

**Files:** `client/src/lib/builder-code.ts`, `server/routes.ts` (builder code endpoints)

### Swap Receipts

After every successful swap, a receipt is logged server-side for analytics and attribution tracking.

```
POST /api/uniswap/swap-receipt
├── txHash (deduplicated — no double-counting)
├── tokenIn, tokenOut, amountIn, amountOut
├── builderCode used for attribution
└── Stored in swap_logs table
```

### Uniswap v4 LP Positions

Graduated builder tokens are paired with SCOUT in Uniswap v4 pools. The platform tracks LP position NFT IDs and monitors pool health through the admin dashboard.

---

## Conviction Market

The core economic mechanism. A single global SCOUT pool where users lock tokens on builders they back.

| Mechanism | Detail |
|-----------|--------|
| **Pricing** | Score-ratio-based — each builder's conviction unit price is proportional to their normalized score |
| **Zero-sum** | Score changes redistribute pool value. Improving builders → early backers profit. Declining builders → late backers lose |
| **Lock fee** | 1% paid to the builder (ongoing income stream) |
| **Unlock fee** | 1% burned in the existing Base market contract; does not guarantee token-price appreciation |
| **Scoring** | 55% conviction unit share + 45% Builder Intelligence Score (BQI + TalentRadar + Talent Protocol + snapshot growth) |
| **Campaign** | 100K SCOUT per user with Talent Protocol profile, 10-month linear vesting at 10K/month |
| **Deposits** | Base ERC-20 transfers to the configured market token → on-chain verification via Alchemy RPC → internal account credit |
| **Withdrawals** | Automated processing via pool wallet private key signing ERC20 transfers |

---

## Architecture

```
client/                     server/
├── src/                    ├── services/
│   ├── pages/              │   ├── bankr.ts          ← Bankr Agent + Partner API
│   │   ├── landing.tsx     │   ├── bankr-signals.ts  ← Verified signal publishing
│   │   ├── talent-market   │   ├── uniswap-swap.ts   ← Uniswap Trading API
│   │   ├── builder-portal  │   ├── talent-market.ts   ← Conviction market logic
│   │   └── scout.tsx       │   ├── scout.ts           ← AI scouting (xAI Grok)
│   ├── components/         │   ├── review.ts          ← Deep builder reviews
│   │   └── dashboard/      │   ├── traction.ts        ← Social traction analysis
│   │       ├── trade-      │   ├── talentRadar.ts     ← Predictive model
│   │       │   dialog.tsx  │   ├── scoring.ts         ← BQI + archetype engine
│   │       ├── bankr-      │   ├── twitter.ts         ← X API integration
│   │       │   panel.tsx   │   ├── talent.ts          ← Talent Protocol API
│   │       └── launch-     │   ├── dexscreener.ts     ← Market data
│   │           token.tsx   │   └── inference-tracker   ← Cost tracking
│   └── lib/                ├── routes.ts              ← REST API (~3800 lines)
│       └── builder-code    ├── storage.ts             ← Database operations
│                           └── auth.ts                ← SIWE + admin auth
shared/
└── schema.ts               ← Drizzle ORM models
```

### Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, Vite, Wouter, TanStack React Query |
| **Backend** | Node.js, Express 5, RESTful JSON API |
| **Database** | PostgreSQL, Drizzle ORM, drizzle-zod |
| **Auth** | SIWE (Sign-In with Ethereum) for builders, email/password for admins |
| **Web3** | wagmi v2, viem, OnchainKit (Coinbase) |
| **Chain** | Base (Chain ID 8453) |
| **AI** | xAI Grok API |
| **UI** | shadcn/ui, Radix UI, Tailwind CSS v4 |

---

## API Endpoints

### Bankr

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/bankr/status` | GET | User | Check if Bankr API is configured |
| `/api/bankr/info` | GET | User | Agent wallet and social account info |
| `/api/bankr/balances` | GET | User | Token balances (optional `?chain=`) |
| `/api/bankr/prompt` | POST | Admin | Submit agent prompt |
| `/api/bankr/job/:jobId` | GET | User | Poll prompt job status |
| `/api/bankr/partner-status` | GET | User | Partner config (wallets, fee split) |
| `/api/bankr/signals-status` | GET | Admin | Signal provider registration status |
| `/api/bankr/signals-register` | POST | Admin | Register as signal provider |
| `/api/bankr/simulate` | POST | Admin | Simulate token launch |
| `/api/bankr/deploy` | POST | Admin | Execute token launch + auto-publish signal |

### Uniswap

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/uniswap/quote` | POST | User | Get swap quote with ERC-8021 attribution |
| `/api/uniswap/swap-receipt` | POST | User | Log completed swap for analytics |
| `/api/token/:address/builder-code` | GET | Public | Resolve builder code for a token |
| `/api/builders/:id/builder-code` | POST | Admin | Assign builder code |

### Public Agent API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/public/scout-service` | GET | Discoverable agent service (tiered API key access) |
| `/.well-known/ai-plugin.json` | GET | AI plugin manifest |
| `/llms.txt` | GET | LLM-readable platform description |

---

## Environment Variables

```env
# Bankr
BANKR_API_KEY=          # Agent chat, wallet monitoring
BANKR_PARTNER_KEY=      # Token deployment (Partner API)
BANKR_DEPLOY_WALLET=    # Deployment wallet address
BANKR_FEE_WALLET=       # Fee recipient address
BANKR_FEE_SPLIT=        # Partner fee percentage (default: 50)

# Blockchain
ALCHEMY_API_KEY=        # On-chain verification (Base RPC)
POOL_WALLET_PRIVATE_KEY= # SCOUT withdrawal processing

# AI
XAI_API_KEY=            # xAI Grok (scouting, reviews, chat)

# Social
X_BEARER_TOKEN=         # Twitter/X read access
X_API_KEY=              # Twitter/X write access
X_API_SECRET=
X_ACCESS_TOKEN=
X_ACCESS_SECRET=

# Data
TALENT_API_KEY=         # Talent Protocol builder scores
DATABASE_URL=           # PostgreSQL connection
```

---

## Setup

```bash
# Install dependencies
npm install

# Push database schema
npm run db:push

# Start development server
npm run dev
```

The app runs on port 5000 by default (serves both API and frontend).

---

## Synthesis Hackathon

BuilderScout is submitted to the **Synthesis Hackathon** under **Team Zeno**.

| Track | Description |
|-------|-------------|
| **Best Bankr LLM Gateway Use** | Agent chat, token deployment, signal publishing, self-funding economics |
| **Agentic Finance (Best Uniswap API Integration)** | Trading API swaps, ERC-8021 attribution, swap receipts |
| **Agent Services on Base** | Full-stack agent service on Base with public API |
| **Agents With Receipts (ERC-8004)** | On-chain agent identity minted on Base |
| **Synthesis Open Track** | Complete DeFi primitive for builder capital allocation |

**On-chain identity:** [ERC-8004 registration tx](https://basescan.org/tx/0x6d2cbdf79179e36abc553c1eaf17ddfd56cef3f4d70739a301d78a66c972fe8a) | [Self-custody transfer tx](https://basescan.org/tx/0x951f3d5a7ee18a6124727483c4f55bba3844e08cebbe6f0b53abb9084595a9ed)

---

## Suggested Repository Metadata

**Description:** DeFi primitive for builder capital allocation on Base — conviction market, AI scouting, Bankr token launches, Uniswap swaps with ERC-8021 attribution

**Topics:** `defi` `base` `uniswap` `bankr` `erc-8021` `erc-8004` `ai-agents` `talent-protocol` `conviction-market` `scout-token` `builder-economy` `typescript` `react` `express` `postgresql`

---

## License

MIT
