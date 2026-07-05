---
name: scout_balances synthetic user IDs
description: The scout_balances table stores two kinds of rows; FK on user_id was wrong
---

## Rule
`scout_balances` intentionally stores both real user balances AND builder fee credit rows using synthetic keys like `"builder_<id>"`. The `scout_balances_user_id_fk` FK was wrong for this table and has been dropped.

**Why:** `lockScout` credits a fee to the builder using a synthetic user ID that doesn't exist in the `users` table. Adding the FK blocked all lock operations.

**How to apply:** Never re-add a FK from `scout_balances.user_id` to `users.id`. This is by design.
