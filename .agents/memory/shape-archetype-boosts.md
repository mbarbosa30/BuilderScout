---
name: Shape archetype boosts
description: How BQI shape archetypes (Open Source Maintainer, Consistent Shipper) boost scores in scoring.ts
---

## Rule
Shape archetype classification happens BEFORE rawBqi computation.
Boosts apply to `boostedCodeScore = codeScore + boost` (capped at 1.0).
Then rawBqi is recomputed using boostedCodeScore.

- Open Source Maintainer: +0.03 to codeScore. Triggers when forkRatio > 0.05 (forked repos / total repos).
- Consistent Shipper: +0.02 to codeScore. Deferred (requires snapshot history, not available in scoring context).

**Why:** First implementation added +3/+2 directly to final BQI (wrong scale — BQI is 0-100 from weighted fractions × 100). Boost should be on the codeScore fraction (0-1) before scaling.

## Serial Launcher is NOT a shape archetype
Serial Launcher is a domain tag (written to `githubDomainTag` in credentials). It is NOT in the shape archetype switch/classification. The ARCHETYPE_COLORS map includes it for display purposes only.

## Archetype detection order
1. Open Source Maintainer (fork ratio check)
2. Code-First (codeScore > 0.6)
3. Social Builder (socialScore > 0.6)
4. Onchain Native (onchainScore > 0.6)
5. Full Stack (all three > 0.4)
6. Emerging (fallback)
