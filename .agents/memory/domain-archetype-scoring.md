---
name: Domain archetype scoring
description: How domain credentials are computed in traction.ts and how they flow into scoring/radar
---

## Rule
Per-repo scoring: `pts = (hasMatchingTopic ? 1 : 0) + (hasMatchingLanguage ? 1 : 0) + (hasMatchingKeyword ? 1 : 0)` (0-3 pts per repo).
`domainScore = min(100, totalPoints * 7)`.
Domain tag fires when domainScore >= 40.
`githubDomainScore = max(ai, defi, nft, infra, data, security)` scores.

**Why:** Spec required per-repo multi-signal scoring (not per-signal sum). Old implementation summed across repos without weighting or language/keyword separation.

## Domain tag names
Always full display strings — `"AI Builder"`, `"DeFi Protocol"`, `"NFT/GameFi"`, `"Infrastructure"`, `"Data/Analytics"`, `"Security"`. Never abbreviations like `"AI"` or `"Infra"`.

## Credential keys
`githubAiTopicScore`, `githubDefiTopicScore`, `githubNftTopicScore`, `githubInfraTopicScore`, `githubDataTopicScore`, `githubSecurityTopicScore`, `githubDomainScore`, `githubDomainTag`.

## Serial Launcher
Stored as `githubDomainTag` (domain tag, not shape archetype). Triggered if builder has ≥2 launched tokens matched by builderCode (primary) or twitterHandle (fallback), AND no GitHub domain tag was assigned.
