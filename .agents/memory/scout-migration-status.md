---
name: SCOUT migration status policy
description: Durable distinctions for publishing new Solana SCOUT, legacy Base SCOUT, and holder-transition information.
---

Keep new Solana SCOUT distinct from legacy Base SCOUT and from ZENO. The legacy exchange deposit wallet is neither token contract. Never point a new-token trade link at the old Base token.

BuilderScout is a chain-agnostic builder-intelligence product, not a Base, Celo, or Solana project. Treat SCOUT deployments and the Base-specific conviction market as network-specific features, not the product's identity or primary value proposition.

Treat snapshot timing, eligibility, deposit instructions, and exchange terms as project-supplied unless independently verified. Label graduation, bridge, and distribution milestones “Not yet confirmed” until confirmed. A stated 1:1 exchange is by token quantity, not guaranteed market value. Eligible locked positions, wallet balances, and campaign credits are separate; do not add a personal checker without real claim records.

Proposed reserve uses and liquidity/fee mechanics remain plans unless deployed settings and operational paths are verified. Separate holder distributions from launchpad reserve unlocks and do not infer treasury revenue from total pool fees.

The user chose custodial deposits: reuse the existing EVM treasury for the new Base and Celo assets, and use a separate Solana treasury. Keep each asset balance and withdrawal on its own network; do not bridge or merge them with the legacy Base market ledger.

**Why:** the user clarified that BuilderScout itself is not a chain project and chose platform custody with chain-separated assets. The shared EVM address is a treasury choice, not evidence that balances are interchangeable.

**How to apply:** lead with chain-agnostic builder intelligence on product surfaces. Keep the legacy Base market contract and ledger distinct from the newer token deployments. Require the matching treasury signer and each network's native transaction fees before enabling transfers; never bridge or silently combine balances.
