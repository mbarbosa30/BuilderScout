---
name: Model health interpretation
description: Why successful calibration is insufficient evidence of applied scores or forecasting quality.
---

Assess calibration success, score publication, and prospective predictive validity as separate questions.

**Why:** A production investigation found a completed calibration newer than all stored builder-score updates. Non-null scores and a recent calibration record could therefore make the models appear healthy without demonstrating that stored scores used the new weights. Proxy correlations also do not demonstrate improvement against future outcomes.

**How to apply:** Check the applied model version and roster-wide refresh completion, not just the latest calibration timestamp. Report outcome-based validation separately, and distinguish inference, heuristic scoring, proxy calibration, and actual outcome-trained candidates in user-facing explanations.

Publication recovery must be independent of null-score seeding and snapshot freshness.

**Why:** Production logs confirmed that a terminated database connection caused an individual score write to fail while the refresh still reported completion. A subsequent calibration-only run advanced the weights again. Since every builder already had an older non-null score and recent snapshots, neither startup seeding nor the freshness-based catch-up repaired publication.

**How to apply:** Treat a saved calibration as pending until its durable publication work is complete. Retry failed or interrupted work without retraining, and keep publication writes on the connection that owns the cross-instance lock so connection loss also stops the writer.

Full-roster Radar batches must precompute shared metric distributions once and reuse them for each builder.

**Why:** Rebuilding each full-population distribution inside every builder's score calculation made batch scoring quadratic and kept a production 5,567-builder publication from staging any rows.

**How to apply:** For batch scoring, sort each universe metric once and use binary-search percentile ranks; preserve per-builder scoring parity with tests.

Published score-detail payloads have their own version, separate from BQI/Radar formula versions. A profile must read details from the exact completed calibration publication and never reconstruct missing dimensions by rescoring the full roster on a request.

**Why:** Adding stored dimensions and forecast context should refresh old publication records without misrepresenting a formula change, and public profile reads must remain bounded and calibration-consistent.

**How to apply:** When required publication details change, increment the output-payload version, include it in coverage and recovery checks, and restage the latest roster under its recorded calibration. Keep historical snapshots, and mark legacy or mismatched details explicitly.
