---
name: Publishing port limits
description: Keep the root Replit port configuration compatible with publishing the main app.
---

Expose only the main BuilderScout service for publishing, through local port 5000 to external port 80. The Mockup Sandbox is an editor-only path-routed artifact at `/__mockup/`; do not add its 23636/23637 development ports as external mappings in the root `.replit`.

**Why:** Replit Autoscale accepts one external port, and exposing the sandbox's development port caused the publishing port-conflict check to fail. The artifact is not included in production serving routes.

**How to apply:** Keep exactly one `[[ports]]` entry in the root `.replit`. Preserve the artifact's internal path routing and leave `ignorePorts` false.
