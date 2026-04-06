# Farcaster Domain Verification Setup

The `farcaster.json` file requires a signed `accountAssociation` to prove
domain ownership for `builderscout.ai`. All three fields (`header`, `payload`,
`signature`) must be replaced together.

## Steps

1. Deploy the app so `https://builderscout.ai/.well-known/farcaster.json` returns 200
2. Go to https://warpcast.com/~/developers/mini-apps
3. Click "Create Mini App" or select your existing app
4. Enter domain: `builderscout.ai`
5. Click "Verify Domain" — Warpcast will generate the signed association
6. Copy the `header`, `payload`, and `signature` values
7. Replace all three `REPLACE_*` values in `farcaster.json`
8. Redeploy

The final values will look like base64-encoded strings, e.g.:
- header: `eyJmaWQiOjE3MzE4LCJ0eXBlIjoiY3VzdG9keSIsImtleSI6Ii4uLiJ9`
- payload: `eyJkb21haW4iOiJidWlsZGVyc2NvdXQuYWkifQ`
- signature: `MHhmNGQz...` (long base64 string)
