# BuilderScout Mini

A lightweight, mobile-first Base MiniApp for the BuilderScout conviction market.

## Features

- **Builder Leaderboard** — Browse builders, scores, share prices, sparklines
- **Lock/Unlock SCOUT** — Back builders with SCOUT tokens
- **My Positions** — View portfolio, P&L per builder
- **SCOUT Swap** — Buy/sell SCOUT via Uniswap on Base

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

## Deployment

Deploy to any platform that supports Next.js (Vercel, Replit, etc.).
Make sure to set `NEXT_PUBLIC_API_URL` to your BuilderScout API domain.

The existing API needs a CORS entry for this MiniApp's domain.
