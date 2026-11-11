---
name: Publishing port limits
description: Keep the root Replit port configuration compatible with publishing the main app.
---

Expose only the main BuilderScout service for publishing, through local port 5000 to external port 80. The Mockup Sandbox is an editor-only path-routed artifact at `/__mockup/`; do not add its 23636/23637 development ports as external mappings in the root `.replit`. Before publishing, stop its preview workflow if those development ports remain open; restart it after publishing.

**Why:** Replit Autoscale accepts one external port. In this workspace, the mockup preview also left duplicate Vite processes listening on 23636 and 23637, and publication continued to fail despite the corrected `.replit` mapping. Stopping the editor-only workflow cleared both listeners. The artifact is not included in production serving routes.

**How to apply:** Keep exactly one `[[ports]]` entry in the root `.replit`. Preserve the artifact's internal path routing, leave `ignorePorts` false, and verify the mockup workflow's open ports are clear during publishing.
