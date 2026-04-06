# BuilderScout Mini

A lightweight, mobile-first Base MiniApp for the BuilderScout conviction market.

## Features

- **Builder Leaderboard** — Browse builders, scores, share prices, sparklines
- **Lock/Unlock SCOUT** — Back builders with SCOUT tokens (with fee breakdown)
- **My Positions** — View portfolio, P&L per builder
- **SCOUT Swap** — Swap ETH for SCOUT with ERC-8021 builder code attribution via Uniswap quote API
- **Builder Profile Cards** — OnchainKit Identity (Avatar, Name, Badge) with social links (X, GitHub)
- **MiniKit Support** — Runs inside Warpcast/Farcaster as a Base MiniApp

## Setup

```bash
cd builderscout-mini
npm install
```

## Environment Variables

Create a `.env.local` file:

```
NEXT_PUBLIC_API_URL=https://your-builderscout-api.replit.app
```

## Development

```bash
npm run dev
```

Runs on http://localhost:3001

## Architecture

This is a standalone frontend that calls the existing BuilderScout API.
No database, no server logic — just a thin client.

## Farcaster MiniApp Setup

Before deploying as a Farcaster MiniApp:

1. Generate your account association at https://warpcast.com/developers
2. Replace the values in `public/.well-known/farcaster.json`:
   - `accountAssociation.header`, `.payload`, `.signature` with your signed values
   - Update frame URLs (`iconUrl`, `homeUrl`, `splashImageUrl`, `webhookUrl`) to your deployed domain
3. Add `icon.png` (200x200) and `splash.png` (1200x630) to `public/`

## Deployment

Deploy to any platform that supports Next.js (Vercel, Replit, etc.).
Make sure to set `NEXT_PUBLIC_API_URL` to your BuilderScout API domain.

The existing API needs `CORS_ORIGINS` env var set to include this MiniApp's domain.

## ERC-8021 Builder Code Attribution

All swaps pass the builder code (`bc_1ef2e021`) to the Uniswap quote API,
which appends the ERC-8021 attribution data suffix to the swap calldata.
This enables onchain fee tracking for BuilderScout.
