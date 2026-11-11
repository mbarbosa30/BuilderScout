---
name: Dependency compatibility
description: Why the wallet dependency tree uses explicit compatibility constraints and legacy peer resolution.
---

Do not remove wallet dependency compatibility constraints solely because a newer
version satisfies a broadly declared peer range. Check actual consumer APIs,
including server-side/CommonJS use, before changing cross-major overrides.

**Why:** Reown accepts peers newer than the application's Wagmi generation, and
automatic peer selection produced imports unavailable in Wagmi v2. Its declared
Zod v3 dependency also has no patched release for an array-validation advisory;
the patched v4 replacement required tests against actual wallet schemas rather
than assuming compatibility from a successful build.

**How to apply:** Keep the dependency compatibility tests when updating wallets,
Zod, JSON-RPC, or UUID. The npm peer resolver crashed on this mixed wallet tree;
legacy peer resolution matches the existing post-merge installation convention.
