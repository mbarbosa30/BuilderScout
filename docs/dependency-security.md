# Dependency security maintenance

The November 11, 2026 dependency audit reported **zero findings** across
`package-lock.json` and `artifacts/mockup-sandbox/package-lock.json`, down from
244 (6 critical, 89 high, 131 moderate, 18 low). No advisories were suppressed.

## Compatibility constraints

- Keep Wagmi's core and connectors on compatible v2/v6 releases. Reown permits
  newer peers, but connectors v8 imports `@wagmi/core/tempo`, which Wagmi v2
  does not export.
- The wallet SDKs still declare Zod v3. There is no patched v3 release for the
  reported array-validation advisory, so all consumers resolve to patched Zod
  v4. The application uses `.issues` rather than the removed `.errors` alias.
  `server/dependency-security.test.ts` exercises actual Reown sign-in/theme
  schemas, Coinbase's single-argument record schema, and Drizzle insert schemas.
  Keep these checks when changing wallet or validation dependencies.
- Legacy CommonJS wallet clients resolve UUID to v11, which provides the patched
  implementation without requiring an ESM-only release.
- Jayson v5 removes the vulnerable `stream-json` dependency. Its JSON-RPC request
  API is covered by the compatibility checks.
- The legacy Drizzle migration loader resolves to a patched esbuild. Runtime
  application builds use the newer direct esbuild dependency.
- `.npmrc` preserves the legacy-peer resolution already used by the post-merge
  script. The default npm peer resolver crashed while resolving the mixed
  wallet dependency tree.

## Verification

```sh
npm run build
BASE_PATH=/__mockup/ npm run build --prefix artifacts/mockup-sandbox
npx vitest run server/dependency-security.test.ts
npm ls zod uuid ws esbuild --all
```

All four checks passed. The application workflow was restarted and the public
landing page rendered successfully. Wallet signing and authenticated pages were
not exercised in the browser.

The broader checks are **not green**:

- `npx vitest run`: 129 passed, 8 failed. Six failures are in
  `market-concurrency.test.ts`, whose claim fixtures do not create the verified
  users now required by `claimInitialBalance`. Two are in
  `score-publication.test.ts`, whose expected custom calibration weights do not
  include the confidence notes required to activate those weights.
- `npm run check`: 33 TypeScript errors remain, including incomplete builder
  card props, route parameter types, authentication model mismatches, and
  snapshot-service errors. These are not waived or hidden by this change.

The dependency-specific compatibility checks and both builds pass independently
of those broader failures. Re-run the dependency audit after future updates;
passing builds alone do not establish that packages are free of known advisories.
