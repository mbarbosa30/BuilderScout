---
name: Bankr balance endpoint resilience
description: How BuilderScout handles a valid Bankr key when the balance resource is unavailable.
---

## Rule
Treat a Bankr balance-route 404 as an unavailable provider capability, not a retryable application failure. Preserve existing economics data, mark only the economics poller disabled, and do not repeatedly call the unsupported resource.

**Why:** A valid project key can pass the Bankr health and identity endpoints while its balance route returns 404. Retrying this condition creates noisy failures without refreshing data.

**How to apply:** When re-enabling or changing economics polling, validate the balance resource with the active provider contract first. Keep provider errors typed so permanent capability failures can be distinguished from temporary network failures.