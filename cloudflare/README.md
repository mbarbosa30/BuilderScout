# Cloudflare deployment work-in-progress

This project can be built as a Node.js container and fronted by a Cloudflare
Worker. The current Replit deployment is unchanged; `wrangler.jsonc` is a
separate deployment target.

**Preferred always-on cutover host:** Fly.io (`fly.toml` + `Dockerfile`). See
`docs/deploy-env.md` for the environment variable checklist and `.env.example`.

## D1 migration warning

The current `Dockerfile` and `wrangler.jsonc` are only a PostgreSQL-based
container scaffold. They are **not** compatible with the selected Cloudflare D1
target and must not be treated as a D1 deployment.

The current app uses PostgreSQL-specific schema and SQL. A Node.js container
cannot access a D1 Worker binding directly. D1 also does not accept explicit
`BEGIN`/`COMMIT` transactions; atomic writes must use D1 batches or be redesigned
around supported Worker-side operations. The D1 runtime, schema, transaction
boundaries, and migrations still need implementation and validation.

## Current blockers before production cutover

- The app's current `DATABASE_URL` is Replit-managed PostgreSQL. Production data
  has not been exported or imported. The existing empty D1 database was not
  reused; a dedicated D1 database must be provisioned after confirming its
  ownership and intended use.
- Production secrets must be added to Cloudflare Worker secrets. Do not put
  values in this repository, in Wrangler configuration, or in chat.
- The app currently starts periodic data, notification, reward, deposit, and
  withdrawal jobs inside the Express process. Cloudflare's Durable Object
  Containers are not a reliable always-on scheduler. Those jobs need a durable
  scheduled execution path before claiming full production parity.
- Production auth sessions are stored in PostgreSQL. Preserve the session
  table and `SESSION_SECRET` during the database move so existing sessions
  remain valid where possible.
- The separate `builderscout-mini/` app has its own deployment and API origin;
  it must be repointed and independently hosted if the full product must not
  depend on Replit.
- A Cloudflare Container deployment requires the account to have Containers
  enabled. Verify eligibility and deployment limits before cutover.

## Existing PostgreSQL container scaffold

The Dockerfile rewrites Replit's private npm proxy URLs only in its temporary
build context. It does not modify `package-lock.json`.

```sh
docker build -t builderscout-cloudflare .
```

The current container requires a valid PostgreSQL `DATABASE_URL` and the
production secrets listed in `cloudflare/worker.mjs`. Do not start it against
production until its database target and wallet signing keys are verified.

## D1 migration and cutover gates

1. Implement a D1-compatible runtime, schema, transaction strategy, and local
   migrations. Keep the Replit PostgreSQL path unchanged during development.
2. Provision a dedicated D1 database only after its ownership and intent are
   confirmed; do not reuse or overwrite the existing empty database by default.
3. Export a verified PostgreSQL source backup, import a conversion into the
   isolated D1 target, and reconcile table counts, auth/session behavior, and
   critical SCOUT accounting invariants.
4. Add required secrets through Cloudflare's secure settings and move periodic
   work to a durable scheduler; never commit secrets or run duplicate financial
   workers.
5. Test the complete app and MiniApp against an isolated Cloudflare deployment.
   Do not send real transfers during verification.
6. Change DNS or production traffic only after validation and separate user
   approval. Keep Replit's app and database intact for rollback.
