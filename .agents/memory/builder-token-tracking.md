---
name: Builder-token tracking scope
description: Standing scope for builder-token analytics and Bankr background usage.
---

Builder-token price/revenue tracking and automatic Bankr balance polling are disabled. Preserve historical records, keep SCOUT market data and lock/unlock behavior, and leave explicitly invoked integrations intact unless the user asks to change them.

**Why:** The user chose to stop background builder-token tracking and prioritize builder intelligence and SCOUT market utility; third-party launchpad work can wait.

**How to apply:** Do not re-enable token snapshot jobs, per-builder price lookups, or Bankr balance polling by default. Separate background analytics from user-triggered launches, rewards, or other existing actions.
