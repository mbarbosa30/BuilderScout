---
name: Publishing port limits
description: Keep the root Replit port configuration compatible with publishing the main app.
---

The user explicitly selected **Reserved VM**, not Autoscale. Preserve that deployment choice.

**Why:** The user confirmed “reserved VM” after an incorrect change back to Autoscale. An undocumented internal target name is not evidence that the deployment type is wrong.

**How to apply:** Use the supported publishing configuration tool with target `vm` when configuring Reserved VM. Do not switch to Autoscale to troubleshoot an unrelated publishing error.

Expose only the main BuilderScout service for publishing, through local port 5000 to external port 80. The Mockup Sandbox is an editor-only path-routed artifact at `/__mockup/`; do not add its development ports as external mappings in the root `.replit`.

**Why:** Replit Autoscale accepts one external port. However, local listeners are not proof of external mappings or the cause of a publishing failure. Publishing still returned “stopped without reporting an outcome” after removing extra mappings and stopping the mockup listeners. Do not claim that stopping the preview fixes publishing.

**How to apply:** Keep exactly one `[[ports]]` entry in the root `.replit`. Preserve the artifact's internal path routing and leave `ignorePorts` false. Diagnose subsequent failures from the actual publishing outcome and build records, rather than repeating port edits.
