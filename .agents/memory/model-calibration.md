---
name: Model health interpretation
description: Why successful calibration is insufficient evidence of applied scores or forecasting quality.
---

Assess calibration success, score publication, and prospective predictive validity as separate questions.

**Why:** A production investigation found a completed calibration newer than all stored builder-score updates. Non-null scores and a recent calibration record could therefore make the models appear healthy without demonstrating that stored scores used the new weights. Proxy correlations also do not demonstrate improvement against future outcomes.

**How to apply:** Check the applied model version and roster-wide refresh completion, not just the latest calibration timestamp. Report outcome-based validation separately, and distinguish inference, heuristic scoring, proxy calibration, and actual outcome-trained candidates in user-facing explanations.
