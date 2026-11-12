---
name: SCOUT backing eligibility
description: Builder-code requirements for discovering and backing builders in the SCOUT market.
---

Builder codes are optional for market discovery, receiving backers, locking SCOUT, and admin pool seeding. Treat builder codes as optional attribution metadata, never as proof of eligibility.

**Why:** The user clarified that a builder should not need a code to be backed or receive a SCOUT lock.

**How to apply:** Keep code-based transaction attribution separate from lock eligibility. Check service validation, search/discovery filters, leaderboard joins, and admin seeding UI whenever market eligibility changes.
