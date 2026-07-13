---
name: Twitter signal key mismatch
description: Legacy credential path stored different twitter field names than the scoring system expects; fix is derive helpers that check both sets of keys.
---

## The rule
`scoring.ts` (and `model-calibration.ts`) must use the three exported derive helpers for twitter engagement signals — never read these fields directly with `getCredNumZero`:

- `deriveTwitterLikeVelocity(b)` → checks `twitterLikeVelocity` first, falls back to `twitterAvgLikes`
- `deriveTwitterEngagementRate(b)` → checks `twitterEngagementRate` first, computes from `(avgLikes+avgRetweets)/avgImpressions`
- `deriveTwitterTweetsPerWeek(b)` → checks `twitterTweetsPerWeek` first, falls back to `twitterRecentTweetCount/4`

**Why:** Two distinct code paths wrote credentials with different field names.  The OLD traction path stored `twitterAvgLikes`, `twitterAvgImpressions`, `twitterRecentTweetCount` (208 of 351 builders). The NEW `getUserWithEngagement` X-refresh path stores `twitterLikeVelocity`, `twitterEngagementRate`, `twitterTweetsPerWeek`. Reading only the new names gave 0/351 coverage on all three signals.

**How to apply:** Any new code in scoring.ts or model-calibration.ts that needs twitter engagement signals must use the helpers, not raw cred key reads. The helpers are exported from `server/services/scoring.ts`. The X-refresh filter in builder-snapshots.ts now also re-fetches legacy builders (those with `twitterFollowers` but missing `twitterLikeVelocity`) so real values gradually replace derived approximations.
