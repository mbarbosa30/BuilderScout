---
name: Calibration proxy root cause + fix
description: Why BQI calibration correlations were near-zero and how the outcome proxy was fixed.
---

## The problem
`computeSustainedActivityProxy` was 80% snapshot-trajectory + 20% domain.
With ~1.5 avg snapshots/builder the trajectory component was 0 for 60%+ of builders,
making the proxy vector flat → Pearson correlations ~0 → calibration fell back to
design defaults (signalQuality=0.031, isDefault=true).

## The fix (server/services/model-calibration.ts)
Replaced with a 5-component proxy that works even with 0 snapshots:
- 35% multi-platform presence (which credential platforms are non-zero)
- 20% cross-platform depth (meaningful values on 2+ platform types)
- 20% recent activity (github30d, github7d, walletVerified, twitterLastTweetAt, talentProjectCount)
- 15% snapshot trajectory (original component, now a bonus not dominant)
- 10% domain expertise (githubDomainScore)

**Why:** Builders with 1 snapshot still have rich credential data. Presence signals have
real variance across the population → correlations become meaningful.

## Talent Protocol project extraction (server/services/talent.ts)
Piggybacked on the existing `getAllDataPoints` call (zero extra API requests).
Any credential slug NOT in `CREDENTIAL_SLUGS_TO_FETCH` or `HUMAN_VERIFICATION_SLUGS`
is counted as a "bonus credential" (projects, hackathons, work experience).
New fields stored in credentials JSONB: `talentBonusCredentials`, `talentProjectCount`,
`talentRecentProjectDays` (days since most recent bonus credential was recalculated).

## Results after re-run (July 2026, population=252)
Before: code:0.000, social:0.031, onchain:0.000, verification:0.026, ecosystem:0.000
After:  code:0.595, social:0.705, onchain:0.633, verification:0.322, ecosystem:0.650
signalQuality: 0.031 → 0.705 | isDefault: true → false

**How to apply:** If calibration ever reverts to isDefault=true, check whether
snapshots are growing or whether the proxy logic needs more credential-based signals.
Force a re-run via admin dashboard or `runModelCalibration(true)` in a tsx script.
