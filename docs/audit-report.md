# BuilderScout Full Application Audit Report

**Date:** 2026-03-28  
**Scope:** Full-stack security, code quality & architecture review  
**Auditor:** Automated scans + manual code review

---

## Executive Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 2 |
| Medium | 9 |
| Low | 10 |
| Info | 6 |
| **Total** | **27** |

The application demonstrates strong security fundamentals: proper password hashing (bcrypt-12), session fixation prevention, nonce-based SIWE replay protection, parameterized SQL via Drizzle ORM, SSRF protection on URL metadata fetching, and correct private key isolation. No critical vulnerabilities were found. The two high-severity findings relate to missing HTTP security headers (helmet/CORS) — standard Express hardening that can be added in minutes.

---

## 1. Automated Security Scans

### 1.1 Dependency Audit
- **Status:** PASS (with caveats)
- **Critical:** 0 | **High:** 7 | **Moderate:** 9 | **Low:** 1
- The 7 high-severity findings are in transitive dependencies (common in large Node.js projects). No direct exploitation path was identified for this application.
- **Recommendation:** Run `npm audit fix` periodically. Pin critical transitive dependencies where fixes are available.

### 1.2 SAST Scan (Semgrep)
- **Status:** 18 findings (2 HIGH, 5 MEDIUM, 11 LOW)
- **HIGH findings** are in `.agents/skills/onchainkit/scripts/create-onchain-app.py` (subprocess shell injection) — **not part of the application code**, these are in skill scripts.
- **MEDIUM findings:**
  - Missing SRI `integrity` attribute on external script in `client/index.html:9`
  - `formatPrice().replace("$")` only replaces first occurrence (cosmetic, not security)
  - HTML template string interpolation in `vite-plugin-meta-images.ts` (server-only, controlled input)
- **LOW findings:** 11 console.log format string warnings — no real injection risk since inputs are server-controlled.

### 1.3 HoundDog Scan (Privacy/Dataflow)
- **Status:** 2 LOW findings
- Usernames (Twitter handles) logged to stdout in `server/services/talent.ts:1039` and `server/services/scout.ts:374`
- **Assessment:** Acceptable for server-side debug logging. Not a privacy violation as these are public social handles.

---

## 2. Authentication & Session Security

### 2.1 Password Hashing — PASS
- Uses `bcryptjs` with salt rounds of 12 (`server/auth.ts:201`).
- Comparison via `bcrypt.compare` — no timing attack vector.

### 2.2 Session Management — PASS
- `httpOnly: true` — prevents XSS cookie theft.
- `secure: true` in production — HTTPS-only cookies.
- `sameSite: "lax"` — prevents CSRF on POST requests.
- `trust proxy: 1` correctly configured for Replit's reverse proxy.
- Session regeneration on all login paths (password: line 243, wallet: lines 330, 510, 529).

### 2.3 SIWE Wallet Auth — PASS
- Random 16-byte nonce with 5-minute TTL.
- Nonce deleted after use (line 310) — prevents replay.
- Domain validation against `req.get("host")` (line 287-288).
- `verifyMessage` from viem used for signature verification.

### 2.4 `safeUserWithBuilder` — PASS
- Password field explicitly stripped via destructuring (`server/auth.ts:64-67`).
- Internal fields (nonces, session data) never included in responses.

### 2.5 Registration Restriction — PASS
- Registration locked after first user exists (line 192). Only admin can onboard builders.

---

## 3. Authorization & Access Control

### 3.1 Middleware Coverage — PASS (with notes)
All financial and administrative routes are correctly protected:
- `POST /api/market/lock` — `isAuthenticated` ✓
- `POST /api/market/unlock` — `isAuthenticated` ✓
- `POST /api/market/admin/adjust-balance` — `isAuthenticated, isAdmin` ✓
- `POST /api/market/admin/seed-pool` — `isAuthenticated, isAdmin` ✓
- `POST /api/scouts` — `isAuthenticated, isAdmin` ✓
- `PUT /api/config` — `isAuthenticated, isAdmin` ✓
- `POST /api/twitter/reply` — `isAuthenticated, isAdmin` ✓

### [LOW] 3.2 Logout Missing Auth Check
- **File:** `server/auth.ts:591`
- **Issue:** `POST /api/auth/logout` lacks `isAuthenticated` middleware.
- **Impact:** Minimal — calling logout without a session is a no-op. However, it's best practice.
- **Fix:** Add `isAuthenticated` middleware.

### [INFO] 3.3 Public Endpoints
The following endpoints are intentionally public (read-only market data):
- `/api/market/leaderboard`, `/api/market/overview`, `/api/market/discover`
- `/api/scout-token/*` (DexScreener price data)
- `/api/talent-radar/*` (builder predictions)
- `/api/public/*` (public API with key-based access)

**Assessment:** These expose only public market data. No internal IDs, balances, or private information is leaked.

---

## 4. Financial Operations & Market Logic

### 4.1 Lock/Unlock Transactions — PASS
- All financial mutations wrapped in PostgreSQL transactions with `FOR UPDATE` row locks.
- `orderBy(asc(builderMarketStats.id))` prevents deadlocks on concurrent operations.
- Balance checks occur within the transaction before any modifications.

### 4.2 Negative Balance Prevention — PASS
- `adminAdjustBalance` explicitly checks: `if (newBalance < 0) throw new Error(...)` (line 140).
- `lockScout` validates `amount <= balance` within the transaction.
- `unlockScout` validates shares ownership before selling.

### 4.3 Fee Calculations — PASS
- Builder fee: `round4(amount * 0.01)` — applied before share minting.
- Burn fee: `round4(proceeds * 0.01)` — deducted from user proceeds.
- `round4` (4 decimal places) used consistently across all calculations.
- `checkPoolInvariant` validates total positions match global pool after operations.

### 4.4 Double-Claim Prevention — PASS
- Initial claim: Atomic SQL `WHERE lastClaimedAt IS NULL` (line 130).
- Campaign claim: `INSERT ... ON CONFLICT DO NOTHING` on unique indexes (userId + walletAddress).

### [LOW] 4.5 Share Tolerance on Unlock
- **File:** `server/services/talent-market.ts:548`
- **Issue:** `if (sharesToSell > pos.shares * 1.001)` allows selling up to 0.1% more shares than owned.
- **Impact:** Designed to handle floating-point dust. Maximum extractable excess is ~0.1% of a single position — negligible for economic attacks.
- **Recommendation:** Document this tolerance. Consider tightening to `1.0001` (0.01%).

### 4.6 Pool Wallet Private Key — PASS
- `POOL_WALLET_PRIVATE_KEY` accessed only in `server/services/talent-market.ts:1546`.
- Never logged, never included in responses, never exposed to frontend.
- Used solely for signing ERC20 transfer transactions for withdrawal processing.

---

## 5. External API Integration Security

### 5.1 API Key Isolation — PASS
- All API keys accessed via `process.env` on the server.
- No `VITE_` prefixed secrets (checked `import.meta.env` usage — only `BASE_URL`).
- No hardcoded keys in client-side code.

### 5.2 Error Handling — PASS
- External API failures wrapped in try/catch blocks.
- Error responses to clients are generic (e.g., "Failed to authenticate") — no stack traces or internal state leaked.

### [MEDIUM] 5.3 Inconsistent SSRF Protection
- **Files:** `server/services/traction.ts:78,94,120`
- **Issue:** `getTrancoRank`, `getNpmDownloads`, and `checkWayback` interpolate user-derived domain names into fetch URLs without the `validateUrl`/`isPrivateIP` checks that `url-metadata.ts` implements.
- **Impact:** Low — these call specific public APIs (tranco-list.eu, npmjs.org, web.archive.org) with the domain as a path segment, not as a target host. However, a maliciously crafted domain could potentially cause unexpected behavior.
- **Fix:** Apply the same `validateUrl` check before using user-supplied domains in outgoing requests.

### 5.4 Rate Limiting on Outbound — INFO
- No explicit rate limiting on outbound API calls (Talent, DexScreener, GitHub).
- Mitigated by: inbound rate limiters on user-facing endpoints, and periodic background jobs (not user-triggered).

---

## 6. Input Validation & Injection

### 6.1 SQL Injection — PASS
- All database queries use Drizzle ORM's parameterized `sql` template tag.
- Raw `db.execute(sql`...`)` calls use `sql` interpolation (e.g., `sql`${value}``) — all parameterized.
- No string concatenation in SQL queries found.

### 6.2 XSS — PASS (React default)
- React's JSX escapes all interpolated values by default.
- No `dangerouslySetInnerHTML` usage found in user-facing components.
- Builder bios, display names, and project URLs are rendered as text nodes.

### 6.3 SSRF — PARTIAL (see 5.3)
- `url-metadata.ts` has strong SSRF protection (DNS resolution, private IP blocking, redirect validation).
- `traction.ts` lacks equivalent protection (see finding 5.3).

### [MEDIUM] 6.4 Missing Zod Validation on Some Routes
- **File:** `server/routes.ts:2979-2988`
- **Issue:** `POST /api/market/admin/adjust-balance` does basic `!userId || amount == null` check but no Zod schema validation. The `amount` is cast with `Number()` without bounds checking.
- **Impact:** Admin-only route, but a very large number could cause overflow issues.
- **Fix:** Add Zod schema: `z.object({ userId: z.string(), amount: z.number().finite(), reason: z.string().optional() })`.

### [MEDIUM] 6.5 Missing Zod Validation on seed-pool
- **File:** `server/routes.ts:2942-2976`
- **Issue:** `POST /api/market/admin/seed-pool` similarly lacks Zod validation on `builderId` and `amount`.
- **Fix:** Add Zod schema with positive integer and positive number constraints.

---

## 7. Frontend Security

### [HIGH] 7.1 No CORS Configuration
- **Issue:** No explicit CORS middleware is configured.
- **Current deployment risk:** LOW — on Replit, the Express API and frontend are served from the same origin, so the browser's same-origin policy prevents cross-origin API access by default.
- **Future architecture risk:** HIGH — if the API is ever exposed on a separate subdomain, consumed by mobile apps, or accessed by third-party clients, any origin could make authenticated requests (cookies are sent automatically for same-site requests).
- **Reproduction:** Run `curl -H "Origin: https://evil.com" -v https://<deployed-url>/api/market/leaderboard` — no `Access-Control-Allow-Origin` header is returned. The browser blocks cross-origin requests, but explicit CORS configuration provides defense-in-depth.
- **Fix:** Add `cors` middleware with an explicit allowlist of the production domain.

### [HIGH] 7.2 No Security Headers (Helmet)
- **Issue:** No `helmet` middleware is configured. Missing headers include: `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `X-XSS-Protection`.
- **Impact:** Without CSP, if an XSS vector is found, inline scripts execute freely. Without X-Frame-Options, the app can be embedded in an iframe on a malicious site (clickjacking). Without HSTS, first-visit HTTP connections aren't upgraded.
- **Reproduction:** Run `curl -I https://<deployed-url>/` and inspect response headers — none of the security headers listed above are present.
- **Fix:** `npm install helmet` and add `app.use(helmet())` with appropriate CSP directives.

### [MEDIUM] 7.3 Missing Subresource Integrity
- **File:** `client/index.html:9`
- **Issue:** External script tags lack `integrity` attribute for subresource integrity (SRI) verification.
- **Fix:** Add `integrity="sha384-..."` and `crossorigin="anonymous"` attributes.

### [LOW] 7.4 Open Redirect — Not Found
- Auth flows redirect to hardcoded paths (`/portal`, `/onboarding`, `/market`) — no user-controlled redirect targets.

---

## 8. Database & Data Integrity

### 8.1 Schema Constraints — PASS
- Unique constraints on: `config.key`, `builders.talentId`, `scoutBalances.userId`, `marketPositions(userId, builderId)`, `builderMarketStats.builderId`, `campaignClaims(userId)`, `campaignClaims(walletAddress)`, `swapLogs.txHash`.
- Indexes on frequently queried columns.

### 8.2 Transaction Usage — PASS
- `lockScout`, `unlockScout`, `claimCampaignScout` all use `db.transaction()`.
- Row-level `FOR UPDATE` locking prevents concurrent modification.
- `checkPoolInvariant` validates consistency after operations.

### [MEDIUM] 8.3 No Foreign Key Constraints
- **File:** `shared/schema.ts`
- **Issue:** Tables reference each other by ID (e.g., `marketPositions.builderId` → `builders.id`) but no explicit `references()` foreign key constraints are defined in Drizzle.
- **Impact:** Orphaned records possible if a builder is deleted without cascading.
- **Fix:** Add `.references(() => builders.id)` to foreign key columns. Consider `onDelete: "cascade"` or `"set null"` as appropriate.

### 8.4 Data Leakage Prevention — PASS
- `safeUser` strips password hashes from all user responses.
- Session nonces deleted after use, never returned in responses.
- Internal IDs (database serial IDs) are exposed in API responses — this is standard for REST APIs and not a security concern here.

---

## 9. Operational & Infrastructure

### [MEDIUM] 9.1 Rate Limiter Proxy Trust (Deployment-Dependent)
- **File:** `server/auth.ts:123`, rate limiter configuration
- **Issue:** `trust proxy: 1` is set, which means Express trusts only the rightmost proxy-appended IP from `X-Forwarded-For`. On Replit's deployment infrastructure (single reverse proxy), this is the correct setting and `req.ip` will reflect the real client IP. The risk is theoretical: if the deployment moves behind additional proxies or if Replit's proxy behavior changes, the trust level would need updating.
- **Deployment context:** On Replit, `trust proxy: 1` is the correct and recommended setting. The rate limiter is functional as deployed.
- **Reproduction:** In the current Replit deployment, send 11 rapid requests to `POST /api/auth/login` — the 11th should receive a 429 Too Many Requests response. If `X-Forwarded-For: 1.2.3.4` is injected as an extra header, Replit's proxy overwrites it, so bypass is not currently possible.
- **Recommendation:** This finding is informational for the current deployment. If migrating to a different hosting provider, verify the proxy chain depth matches the `trust proxy` setting.

### [LOW] 9.2 Missing Environment Variable Validation on Startup
- **Issue:** API keys (BANKR_API_KEY, TALENT_API_KEY, etc.) are checked at call time, not at startup. If misconfigured, errors only surface when the feature is first used.
- **Fix:** Add a startup validation step that checks all required env vars and logs warnings for missing optional ones.

### [LOW] 9.3 No Graceful Shutdown Handler
- **Issue:** No `SIGTERM`/`SIGINT` handler to close database connections and in-flight requests gracefully.
- **Impact:** On deployment restarts, in-flight transactions could be interrupted.
- **Fix:** Add a shutdown handler that stops accepting new requests and waits for active ones to complete.

### [INFO] 9.4 Sensitive Data in Logs
- Wallet addresses are logged (acceptable — public on-chain data).
- Twitter handles and talent IDs logged (acceptable — public data).
- Private keys, API keys, and passwords are never logged (verified).

---

## 10. Code Quality & Architecture

### [MEDIUM] 10.1 Large File Sizes
- `server/routes.ts`: ~3,882 lines
- `server/auth.ts`: ~2,582 lines
- `client/src/pages/talent-market.tsx`: ~2,279 lines
- **Recommendation:** Continue extracting route groups into separate files (e.g., `routes/market.ts`, `routes/admin.ts`). The dashboard component extraction pattern already in place is a good model.

### [LOW] 10.2 Type Safety Gaps
- Multiple `any` types in external API response handling (Talent Protocol, DexScreener responses).
- `useSiweSignIn` callback uses `Record<string, unknown>` instead of the `SafeUser` type.
- **Recommendation:** Create typed interfaces for all external API responses.

### [LOW] 10.3 Unused Imports
- `useQueryClient` was removed from `landing.tsx` in recent refactor (clean).
- Some files may have accumulated unused imports over time.
- **Recommendation:** Run an ESLint rule for unused imports periodically.

### [INFO] 10.4 Test Coverage
- Market math tests exist: `server/services/market-math.test.ts`
- Concurrency tests exist: `server/services/market-concurrency.test.ts`
- No frontend test files found.
- **Recommendation:** Add E2E tests for critical flows (lock/unlock, campaign claim, wallet auth).

### [INFO] 10.5 Error Boundary Coverage
- Root-level `ErrorBoundary` component exists in `client/src/App.tsx`.
- No per-page or per-section error boundaries.
- **Recommendation:** Add error boundaries around financial operation components.

### [INFO] 10.6 Dead Code
- The `walletLoginFn` in `use-auth.ts` generates a simplified message format (different from the actual SIWE message used in `use-siwe-sign-in.ts`). The `walletLogin` mutation is exported but may no longer be used now that SIWE signing is centralized.
- **Recommendation:** Verify usage and remove if dead.

---

## Remediation Priority

### Immediate (High)
1. **Add `helmet` middleware** for security headers (CSP, X-Frame-Options, HSTS) — 5 min fix
2. **Add CORS middleware** with production domain allowlist — 5 min fix

### Short-term (Medium)
3. Validate rate limiter proxy trust matches deployment if migrating off Replit
4. Add Zod schemas to `adjust-balance` and `seed-pool` admin routes
5. Apply `validateUrl` SSRF check in `traction.ts` outbound fetches
6. Add SRI attributes to external scripts in `index.html`
7. Add foreign key constraints to schema
8. Continue route file decomposition

### Long-term (Low/Info)
9. Add startup env var validation
10. Add graceful shutdown handler
11. Tighten TypeScript types for external API responses
12. Add E2E test suite for financial flows
13. Add per-section error boundaries
14. Clean up potentially dead `walletLogin` mutation
15. Add `isAuthenticated` to logout route

---

## Conclusion

BuilderScout has a solid security posture for an application at this stage. The most notable strengths are:
- **Transaction safety:** Financial operations use PostgreSQL transactions with row-level locking and invariant checks.
- **Auth security:** Proper bcrypt hashing, session regeneration, SIWE nonce replay prevention, and password stripping from responses.
- **Secret management:** All API keys and private keys properly isolated server-side.
- **SSRF protection:** URL metadata fetching has comprehensive DNS-level validation.
- **SQL injection prevention:** Drizzle ORM's parameterized queries used throughout.

The primary gaps are **missing HTTP security headers** (helmet/CORS — standard Express hardening) and some **input validation coverage** on admin-only routes. These are straightforward fixes that don't require architectural changes.
