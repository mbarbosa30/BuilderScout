#!/usr/bin/env node
/**
 * Moves BuilderScout's secrets and data off Replit. Run it in the Replit Shell,
 * from the project folder. Values go straight to Cloudflare or the new database and are
 * never printed or left on disk.
 *
 *   node scripts/move-to-cloudflare.mjs all              data rehearsal, then secrets
 *   node scripts/move-to-cloudflare.mjs secrets          copy secrets to the Worker
 *   node scripts/move-to-cloudflare.mjs data             rehearsal: copy production data to the new database
 *   node scripts/move-to-cloudflare.mjs data --final     cutover copy: requires Replit to be stopped
 *
 * It only ever reads from the Replit database.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { FORWARDED, LIVE_ONLY, REQUIRED } from "../cloudflare/env.mjs";

const WORKER = "builderscout";
const ACCOUNT = "149bd31e0ff4064d067195ce68585b56";
const TOKEN_LABEL = "Cloudflare API token (\"Edit Cloudflare Workers\" template)";
const LIVE_URL = process.env.OLD_SITE_URL || "https://builderscout.ai";
// Ledgers whose newest row shows which copy of the data is ahead.
const LEDGERS = ["scout_transactions", "scout_asset_transactions", "market_transactions"];
// Public settings that wrangler.jsonc owns. A secret of the same name would clash.
const PUBLIC = new Set([
  "APP_URL", "PUBLIC_SITE_ORIGIN", "BANKR_DEPLOY_WALLET", "BANKR_FEE_WALLET", "BANKR_FEE_SPLIT",
  "ADMIN_WALLETS", "SCOUT_TOKEN_ADDRESS", "SCOUT_POOL_WALLET", "SCOUT_BASE_V2_POOL_WALLET",
  "SCOUT_CELO_POOL_WALLET", "SCOUT_SOLANA_POOL_WALLET", "POSM_ADDRESS", "WETH_BASE_ADDRESS", "FEE_WALLET",
]);

class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };

async function ask(label, envName) {
  if (process.env[envName]) return process.env[envName].trim();
  if (!process.stdin.isTTY) stop(`Set ${envName} or run this in an interactive shell.`);
  process.stdout.write(`${label} (hidden): `);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const done = (finish) => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.off("data", onData);
      process.stdout.write("\n");
      finish();
    };
    const onData = (chunk) => {
      // Terminals can wrap pasted text in escape codes.
      for (const char of chunk.replace(/\x1b\[20[01]~/g, "")) {
        if (char === "\u0003") return done(() => reject(new Stop("Cancelled.")));
        if (char === "\r" || char === "\n") return done(() => (value.trim() ? resolve(value.trim()) : reject(new Stop("Nothing entered."))));
        if (char === "\u007f") value = value.slice(0, -1);
        else value += char;
      }
    };
    process.stdin.on("data", onData);
  });
}

/** Connection settings for pg_dump and pg_restore, kept out of the command line. */
export function pgEnv(connectionString) {
  let url;
  try { url = new URL(connectionString); } catch { return stop("That is not a valid postgresql:// address."); }
  if (!/^postgres(ql)?:$/.test(url.protocol)) return stop("The address must start with postgresql://");
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.pathname.length < 2) return stop("The address has no database name after the port.");
  const sslmode = url.searchParams.get("sslmode") || (local ? "disable" : "require");
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: sslmode,
    // Check certificates against the machine's own list unless told otherwise.
    ...(sslmode.startsWith("verify") ? { PGSSLROOTCERT: url.searchParams.get("sslrootcert") || "system" } : {}),
  };
}

/** Find a database address in whatever was copied: a psql command, a .env line, or host=... settings. */
export function tidyAddress(text) {
  const url = /postgres(?:ql)?:\/\/[^\s'"`]+/.exec(text)?.[0];
  if (url) return url;
  const get = (...names) => {
    for (const name of names) {
      const found = new RegExp(`(?:^|[\\s'"_])${name}\\s*[=:]\\s*['"]?([^\\s'",;]+)`, "i").exec(text);
      if (found) return found[1];
    }
  };
  const [host, user, password] = [get("host"), get("user", "username"), get("password")];
  if (!host || !user || !password) return null;
  const database = get("dbname", "database") || "postgres";
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${get("port") || 5432}/${database}?sslmode=${get("sslmode") || "require"}`;
}

/** Say what a pasted value is, or what is wrong with it. */
export function recognise(text, have = {}) {
  const address = tidyAddress(text);
  if (!address) {
    if (/postgres|host\s*=|@/i.test(text)) return { problem: "That address looks incomplete. Copy the whole line that starts with postgresql://" };
    const token = text.replace(/^(bearer|CLOUDFLARE_API_TOKEN\s*=)\s*/i, "").replace(/['"]/g, "").trim();
    if (/^[\w-]{35,}$/.test(token)) return { kind: "token", value: token };
    return { problem: "I don't recognise that. It should be a postgresql:// address or a Cloudflare token." };
  }
  let settings;
  try { settings = pgEnv(address); } catch (error) { return { problem: error.message }; }
  if (/\*{3}|•|<.*>|\{.*\}/.test(decodeURIComponent(address)) || !settings.PGPASSWORD) {
    return { problem: "The password is hidden in that copy. Click the eye or copy button so the real password is included." };
  }
  const host = settings.PGHOST;
  if (host === "helium") return { problem: "That is Replit's DEVELOPMENT database. Choose Production Database, then Settings." };
  const kind = host.endsWith(".psdb.cloud") ? "target" : host.endsWith(".neon.tech") ? "source" : have.source ? "target" : "source";
  // Use the direct connection even if the pooled one was copied.
  const url = new URL(address);
  if (url.port === "6432") url.port = "5432";
  url.hostname = url.hostname.replace("-pooler.", ".");
  return { kind, value: url.toString() };
}

function requireDirect(connectionString) {
  const { PGHOST, PGPORT } = pgEnv(connectionString);
  if (PGHOST.includes("-pooler.") || PGPORT === "6432") {
    stop("That is a pooled address. Use the direct one: port 5432 on PlanetScale, or \"Connection pooling\" off on Neon.");
  }
}

/** The app's driver reads sslrootcert as a file name, so "system" would stop it from starting. */
export function appDatabaseUrl(connectionString) {
  const url = new URL(connectionString);
  if (url.searchParams.get("sslrootcert") === "system") url.searchParams.delete("sslrootcert");
  url.searchParams.delete("sslnegotiation");
  return url.toString();
}

function run(command, args, { env, input } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: [input === undefined ? "ignore" : "pipe", "inherit", "inherit"] });
    child.on("error", () => reject(new Stop(`Could not start ${command}.`)));
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Stop(`${command} failed (exit ${code}).`))));
    if (input !== undefined) child.stdin.end(input);
  });
}

async function connect(connectionString, readOnly) {
  const { default: pg } = await import("pg");
  const env = pgEnv(connectionString);
  const client = new pg.Client({
    host: env.PGHOST, port: Number(env.PGPORT), user: env.PGUSER, password: env.PGPASSWORD, database: env.PGDATABASE,
    ssl: env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: env.PGSSLMODE.startsWith("verify") },
  });
  await client.connect();
  if (readOnly) await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  // Same text form for every value on both servers, so contents can be compared.
  await client.query("SET timezone='UTC'; SET extra_float_digits=1; SET datestyle='ISO'; SET intervalstyle='postgres'; SET bytea_output='hex'");
  return client;
}

const quote = (name) => `"${name.replace(/"/g, '""')}"`;

async function tables(client) {
  const { rows } = await client.query("SELECT schemaname AS s, tablename AS t FROM pg_tables WHERE schemaname IN ('public','drizzle') ORDER BY 1,2");
  return rows;
}

/** Row count and content hash per table, plus where each id counter stands. */
export async function snapshot(client) {
  const result = {};
  for (const { s, t } of await tables(client)) {
    const { rows: [row] } = await client.query(
      `SELECT count(*)::text AS n, coalesce(sum(hashtextextended(x::text, 0)::numeric), 0)::text AS h FROM ${quote(s)}.${quote(t)} x`);
    result[`${s}.${t}`] = `${row.n} rows, hash ${row.h}`;
  }
  const { rows } = await client.query("SELECT schemaname||'.'||sequencename AS name, coalesce(last_value::text,'unused') AS v FROM pg_sequences WHERE schemaname IN ('public','drizzle') ORDER BY 1");
  for (const { name, v } of rows) result[`counter ${name}`] = v;
  return result;
}

export function differences(source, target) {
  return [...new Set([...Object.keys(source), ...Object.keys(target)])]
    .filter((key) => source[key] !== target[key])
    .map((key) => `${key}: Replit ${source[key] ?? "missing"} / new ${target[key] ?? "missing"}`);
}

async function newestIds(client) {
  const present = new Set((await tables(client)).filter(({ s }) => s === "public").map(({ t }) => t));
  const ids = {};
  for (const table of LEDGERS) {
    if (present.has(table)) ids[table] = Number((await client.query(`SELECT coalesce(max(id),0) AS id FROM ${quote(table)}`)).rows[0].id);
  }
  return ids;
}

/** Proof that the old app is stopped: the site is down and nothing uses its database. */
async function requireStopped(source, flags) {
  const probe = (url) => fetch(url, { signal: AbortSignal.timeout(15000), redirect: "manual" }).then((res) => res.status, () => null);
  const status = await probe(`${LIVE_URL}/api/builders?limit=1`);
  if (status === null && (await probe("https://www.cloudflare.com/cdn-cgi/trace")) !== 200) {
    stop("This shell has no internet access, so it cannot tell whether Replit is stopped.");
  }
  if (status !== null && status < 500 && status !== 404) {
    stop(`${LIVE_URL} is still answering (HTTP ${status}). Shut down the Replit deployment first, or new activity would be lost.`);
  }
  if (flags.has("--ignore-connections")) return;
  // The app polls its database every 20 seconds, so a running copy always shows up.
  for (let attempt = 0; ; attempt += 1) {
    const { rows: [{ n }] } = await source.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND usename = current_user AND pid <> pg_backend_pid()");
    if (n === 0) return;
    if (attempt === 9) stop(`${n} other connection(s) are using the Replit database. Stop the deployment and close the database console. If you are sure nothing is running, add --ignore-connections.`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

async function moveData(flags) {
  const final = flags.has("--final");
  const sourceUrl = await ask("Replit PRODUCTION database address", "SOURCE_DATABASE_URL");
  const targetUrl = await ask("NEW database address (direct, not pooled)", "TARGET_DATABASE_URL");
  const sourceEnv = pgEnv(sourceUrl);
  const targetEnv = pgEnv(targetUrl);
  if (sourceEnv.PGHOST === targetEnv.PGHOST && sourceEnv.PGPORT === targetEnv.PGPORT && sourceEnv.PGDATABASE === targetEnv.PGDATABASE) {
    stop("Both addresses point at the same database.");
  }
  requireDirect(targetUrl);
  if (process.env.DATABASE_URL) {
    const dev = pgEnv(process.env.DATABASE_URL);
    if (dev.PGHOST === sourceEnv.PGHOST && dev.PGDATABASE === sourceEnv.PGDATABASE && dev.PGUSER === sourceEnv.PGUSER && !flags.has("--allow-dev-source")) {
      stop("That is this workspace's DEVELOPMENT database. Copy the address of the production one.");
    }
  }

  const workdir = mkdtempSync(path.join(tmpdir(), "builderscout-"));
  const dump = path.join(workdir, "data.dump");
  let source, target;
  try {
    if (final) {
      const watcher = await connect(sourceUrl, false);
      try { await requireStopped(watcher, flags); } finally { await watcher.end().catch(() => {}); }
    }
    source = await connect(sourceUrl, true);
    const major = Number((await source.query("SHOW server_version_num")).rows[0].server_version_num.slice(0, -4));
    const tool = Number(/(\d+)/.exec(spawnSync("pg_dump", ["--version"], { encoding: "utf8" }).stdout ?? "")?.[1] ?? 0);
    if (tool < major) stop(`pg_dump ${tool || "is missing"}; version ${major} or newer is needed.`);

    target = await connect(targetUrl, false);
    if ((await tables(target)).length > 0) {
      const [from, to] = [await newestIds(source), await newestIds(target)];
      const ahead = LEDGERS.filter((table) => (to[table] ?? 0) > (from[table] ?? 0));
      if (ahead.length > 0 && !flags.has("--discard-target")) {
        stop(`The new database has newer records than Replit in ${ahead.join(", ")}. Stopping so they are not erased. If they are only preview tests, add --discard-target.`);
      }
      console.log("The new database already has a copy. It will be replaced.");
    }

    // Dump and comparison read one frozen moment, even while the app is running.
    const { rows: [{ id: frozen }] } = await source.query("SELECT pg_export_snapshot() AS id");
    console.log("1/3 Copying out of Replit...");
    await run("pg_dump", ["--format=custom", "--no-owner", "--no-acl", "--schema=public", "--schema=drizzle", `--snapshot=${frozen}`, `--file=${dump}`], { env: sourceEnv });
    console.log(`    ${(statSync(dump).size / 1048576).toFixed(1)} MB compressed`);

    console.log("2/3 Loading into the new database (all or nothing)...");
    await target.end();
    target = null;
    // Hosted databases own the "public" schema themselves, so leave it in place.
    const list = path.join(workdir, "contents.list");
    const contents = spawnSync("pg_restore", ["--list", dump], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (contents.status !== 0) stop("Could not read the copy that was just made.");
    writeFileSync(list, contents.stdout.split("\n").filter((line) => !/ (SCHEMA|COMMENT) - (SCHEMA )?public /.test(line)).join("\n"));
    await run("pg_restore", ["--clean", "--if-exists", "--no-owner", "--no-acl", "--single-transaction", "--exit-on-error", `--use-list=${list}`, `--dbname=${targetEnv.PGDATABASE}`, dump], { env: targetEnv });

    console.log("3/3 Comparing every table...");
    target = await connect(targetUrl, false);
    await target.query("ANALYZE");
    const [before, after] = [await snapshot(source), await snapshot(target)];
    const wrong = differences(before, after);
    if (wrong.length > 0) stop(`The copies differ:\n  ${wrong.join("\n  ")}`);
    for (const [name, value] of Object.entries(before)) {
      if (!name.startsWith("counter ")) console.log(`    ok ${name}: ${value.split(",")[0]}`);
    }
    console.log(final ? "\nFinal copy matches. Safe to switch APP_MODE to live." : "\nRehearsal copy matches. Replit was not changed.");
  } finally {
    await source?.end().catch(() => {});
    await target?.end().catch(() => {});
    rmSync(workdir, { recursive: true, force: true });
  }
}

/** Does the signing key open the wallet the app is configured to pay from? */
export async function checkWallets(env) {
  const report = [];
  if (env.POOL_WALLET_PRIVATE_KEY) {
    const { privateKeyToAccount } = await import("viem/accounts");
    const raw = env.POOL_WALLET_PRIVATE_KEY.trim();
    let address = null;
    try { address = privateKeyToAccount(raw.startsWith("0x") ? raw : `0x${raw}`).address; } catch { /* reported below */ }
    const expected = env.SCOUT_POOL_WALLET || "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2";
    report.push(["Base/Celo wallet", address?.toLowerCase() === expected.toLowerCase()]);
  }
  if (env.SCOUT_SOLANA_POOL_PRIVATE_KEY) {
    const { default: bs58 } = await import("bs58");
    const { default: nacl } = await import("tweetnacl");
    const raw = env.SCOUT_SOLANA_POOL_PRIVATE_KEY.trim();
    let address = null;
    try {
      const bytes = raw.startsWith("[") ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw);
      address = bs58.encode(nacl.sign.keyPair.fromSeed(bytes.slice(0, 32)).publicKey);
    } catch { /* reported below */ }
    const expected = env.SCOUT_SOLANA_POOL_WALLET || "6em8UagFB2evDYwrmDufX6tkBeG6Y6nHRjZia2t9avvm";
    report.push(["Solana wallet", address === expected]);
  }
  return report;
}

export function collectSecrets(env, databaseUrl) {
  const secrets = { DATABASE_URL: databaseUrl };
  for (const name of FORWARDED) {
    if (name !== "DATABASE_URL" && !PUBLIC.has(name) && env[name]) secrets[name] = env[name];
  }
  return secrets;
}

async function moveSecrets() {
  const databaseUrl = await ask("NEW database address (direct, not pooled)", "TARGET_DATABASE_URL");
  requireDirect(databaseUrl);
  const secrets = collectSecrets(process.env, appDatabaseUrl(databaseUrl));

  for (const name of REQUIRED) {
    if (!secrets[name]) secrets[name] = await ask(`${name} is not set in this shell. Paste its value`, name);
  }
  const wallets = await checkWallets(process.env);
  for (const [name, ok] of wallets) console.log(`${name} key ${ok ? "matches" : "DOES NOT match"} its public address`);
  if (wallets.some(([, ok]) => !ok)) stop("Nothing was sent.");

  const absent = LIVE_ONLY.filter((name) => !secrets[name]);
  if (absent.length > 0) console.log(`Not set on Replit, so not copied: ${absent.join(", ")}`);
  const token = await ask(TOKEN_LABEL, "CLOUDFLARE_API_TOKEN");
  console.log(`Sending ${Object.keys(secrets).length} secrets: ${Object.keys(secrets).join(", ")}`);
  await run("npx", ["wrangler", "secret", "bulk", "--name", WORKER], { env: { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: ACCOUNT }, input: JSON.stringify(secrets) });
}

/** Ask for everything first, check the keys, then do the slow part unattended. */
async function moveAll(flags) {
  const keep = async (label, name) => { process.env[name] = await ask(label, name); };
  const NEEDED = {
    source: ["Replit production database", "SOURCE_DATABASE_URL"],
    target: ["new PlanetScale database", "TARGET_DATABASE_URL"],
    token: ["Cloudflare token", "CLOUDFLARE_API_TOKEN"],
  };
  const have = {};
  for (const [kind, [, name]] of Object.entries(NEEDED)) if (process.env[name]) have[kind] = process.env[name];
  console.log("\nPaste these in any order, pressing Enter after each. Nothing shows as you paste.");
  while (Object.keys(have).length < 3) {
    const left = Object.entries(NEEDED).filter(([kind]) => !have[kind]).map(([, [label]]) => label);
    let text;
    try { text = await ask(`\nStill needed: ${left.join(", ")}\nPaste one`, "__PASTE__"); }
    catch (error) { if (/Nothing entered/.test(error.message)) continue; throw error; }
    const found = recognise(text, have);
    if (found.problem) { console.log(`  Not used. ${found.problem}`); continue; }
    if (found.kind !== "token") {
      try { await (await connect(found.value, true)).end(); }
      catch (error) { console.log(`  That is the ${NEEDED[found.kind][0]}, but it did not connect: ${error.message}`); continue; }
    }
    have[found.kind] = found.value;
    console.log(`  Got it: ${NEEDED[found.kind][0]}${found.kind === "token" ? "" : ", connected"}.`);
  }
  for (const [kind, [, name]] of Object.entries(NEEDED)) process.env[name] = have[kind];
  for (const name of REQUIRED) {
    if (name !== "DATABASE_URL" && !process.env[name]) await keep(`${name} is not set in this shell. Paste its value`, name);
  }
  requireDirect(process.env.TARGET_DATABASE_URL);
  if ((await checkWallets(process.env)).some(([, ok]) => !ok)) stop("A wallet key does not match its public address. Nothing was sent.");
  await moveData(flags);
  await moveSecrets();
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flags = new Set(rest);
  const known = new Set(["--final", "--ignore-connections", "--discard-target", "--allow-dev-source"]);
  const unknown = rest.find((flag) => !known.has(flag));
  if (unknown) stop(`Unknown option: ${unknown}`);
  if (command === "secrets") return moveSecrets();
  if (command === "data") return moveData(flags);
  if (command === "all") return moveAll(flags);
  stop("Usage: node scripts/move-to-cloudflare.mjs all | secrets | data [--final]");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`\nStopped: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
