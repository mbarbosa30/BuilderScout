---
name: Startup import boundary
description: Keep server services independent from the server entrypoint to avoid circular module evaluation during startup.
---

Server service modules must not import runtime helpers from `server/index`; put shared helpers such as logging in independent modules.

**Why:** The entrypoint imports services during boot. A service importing the entrypoint back created a circular evaluation that registered auth routes before `isAuthenticated` initialized, preventing the server from starting.

**How to apply:** When a service needs a shared helper, move or import it from a leaf module with no dependency on the entrypoint. Keep `index.ts` for app composition and startup only.
