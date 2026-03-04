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
- **Authentication**: Custom email/password authentication using bcrypt, with session storage in PostgreSQL. The first registered user becomes an administrator, and public registration is subsequently closed.
- **Onchain Integration**: Leverages Wagmi v2 with injected and Coinbase Wallet connectors, focusing on the Base chain, supporting ERC-8021 Builder Codes.

### Feature Specifications
- **Automated Scouting**: A background service identifies and scores X tweets using Grok AI, enriches data with Talent Protocol scores, and adds qualifying projects to a feed.
- **AI Deep Review**: Conducts comprehensive builder analysis using Grok AI, integrating data from X and GitHub.
- **Traction Analysis**: Assesses builder project traction by analyzing GitHub repositories, X social buzz, Hacker News mentions, Tranco traffic, npm downloads, and Wayback Machine presence.
- **Coinbase Token Manager Integration**: Tracks the lifecycle of launched tokens, including vesting and airdrop statuses, and links to the Coinbase Token Manager for enterprise operations.
- **Bankr Agent API Integration**: Connects to the Bankr Agent API for wallet information, token balances, and natural language interaction with the Bankr AI agent.
- **Bankr Partner API Integration**: Enables programmatic token launches, including simulation previews, and updates scout entries upon successful deployment.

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