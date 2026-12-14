# Cloudflare deployment work-in-progress

This project can be built as a Node.js container and fronted by a Cloudflare
Worker. The current Replit deployment is unchanged; `wrangler.jsonc` is a
separate deployment target.

## Current blockers before production cutover

- The app's `DATABASE_URL` is Replit-managed PostgreSQL. It must be copied to an
  independently hosted PostgreSQL database and verified before Cloudflare can
  serve production traffic. No destination database has been provisioned.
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

## Build locally

The Dockerfile rewrites Replit's private npm proxy URLs only in its temporary
build context. It does not modify `package-lock.json`.

```sh
docker build -t builderscout-cloudflare .
```

The container requires a valid external PostgreSQL `DATABASE_URL` and the
production secrets listed in `cloudflare/worker.mjs`. Do not start it against
production until its database target and wallet signing keys are verified.

## Safe cutover sequence

1. Provision an independent PostgreSQL database and take a verified source
   backup from Replit's Production Database.
2. Restore into the empty target, compare table counts and critical SCOUT
   balances/transactions, and verify session/auth behavior.
3. Add secrets to Cloudflare through its secure secret settings; never commit
   them or copy them into Wrangler vars.
4. Refactor and verify scheduled jobs so exactly one active scheduler can
   process deposits, withdrawals, rewards, scoring, and notifications.
5. Deploy to a temporary Cloudflare URL and test login, read paths, database
   writes, chain RPC reads, and transaction reconciliation without sending
   real transfers.
6. Only after those checks, attach `builderscout.ai`, update the MiniApp API
   origin, and switch traffic. Keep the Replit deployment and database
   untouched until rollback is no longer needed.
