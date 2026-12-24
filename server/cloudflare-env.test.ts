import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module shared with the Worker
import { containerEnv, FORWARDED, LIVE_ONLY } from "../cloudflare/env.mjs";
// @ts-expect-error plain JS command-line tool
import { appDatabaseUrl, checkWallets, collectSecrets, differences, pgEnv, recognise } from "../scripts/move-to-cloudflare.mjs";

const full = Object.fromEntries((FORWARDED as string[]).map(name => [name, "x"]));
const config = readFileSync("wrangler.jsonc", "utf8");

describe("Cloudflare environment", () => {
  it.each([undefined, "", "preview", "LIVE", "true"])("withholds wallet keys and jobs when APP_MODE is %s", mode => {
    const env = containerEnv({ ...full, APP_MODE: mode });
    expect(env.BACKGROUND_JOBS).toBe("off");
    for (const key of LIVE_ONLY) expect(env).not.toHaveProperty(key);
    expect(env.DATABASE_URL).toBe("x");
  });

  it("passes everything only in live mode", () => {
    const env = containerEnv({ ...full, APP_MODE: "live" });
    expect(env.BACKGROUND_JOBS).toBe("on");
    for (const key of FORWARDED) expect(env[key]).toBe("x");
  });

  it("never sends a secret that clashes with a public setting", () => {
    const secrets = collectSecrets(full, "postgresql://neon");
    expect(secrets.DATABASE_URL).toBe("postgresql://neon");
    const vars = [...config.slice(config.indexOf('"vars"')).matchAll(/^\s+"([A-Z_0-9]+)":/gm)].map(m => m[1]);
    expect(vars.length).toBeGreaterThan(10);
    for (const name of vars) expect(secrets).not.toHaveProperty(name);
    for (const name of LIVE_ONLY) expect(vars).not.toContain(name);
  });
});

describe("transfer tool", () => {
  it("decodes credentials and defaults to TLS", () => {
    expect(pgEnv("postgresql://u:p%40ss@db.example.com/app")).toMatchObject({ PGPASSWORD: "p@ss", PGPORT: "5432", PGSSLMODE: "require" });
    expect(() => pgEnv("https://example.com")).toThrow();
  });

  it("handles addresses that verify against system certificates", () => {
    const url = "postgresql://u:p@db.example.com:5432/app?sslmode=verify-full&sslrootcert=system&sslnegotiation=direct";
    expect(pgEnv(url)).toMatchObject({ PGSSLMODE: "verify-full", PGSSLROOTCERT: "system" });
    expect(appDatabaseUrl(url)).toBe("postgresql://u:p@db.example.com:5432/app?sslmode=verify-full");
  });

  it.each([
    ["psql 'postgresql://u:p@x.neon.tech/db?sslmode=require'", "source"],
    ["DATABASE_URL=\"postgresql://u:p@x-pooler.eu.neon.tech/db\"", "source"],
    ["postgresql://u.b:p@a.horizon.psdb.cloud:6432/postgres?sslmode=verify-full&sslrootcert=system", "target"],
    ["psql 'host=a.horizon.psdb.cloud port=5432 user=u.b password=p dbname=postgres sslmode=verify-full'", "target"],
    ["DATABASE_HOST=a.horizon.psdb.cloud\tDATABASE_USERNAME=u.b\tDATABASE_PASSWORD=p", "target"],
    ["Bearer " + "a1_-".repeat(10), "token"],
  ])("recognises %s", (text, kind) => {
    const found = recognise(text);
    expect(found).toMatchObject({ kind });
    if (kind !== "token") expect(found.value).not.toMatch(/6432|-pooler/);
  });

  it.each([
    ["postgresql://u:****@a.horizon.psdb.cloud:5432/postgres", /password is hidden/],
    ["postgresql://u:p@helium/heliumdb", /DEVELOPMENT/],
    ["hello", /recognise/],
  ])("explains what is wrong with %s", (text, problem) => {
    expect(recognise(text).problem).toMatch(problem);
  });

  it("reports changed and missing tables", () => {
    expect(differences({ a: "1", b: "2" }, { a: "1", c: "3" })).toHaveLength(2);
    expect(differences({ a: "1" }, { a: "1" })).toEqual([]);
  });

  it("detects a key that belongs to another wallet", async () => {
    const key = `0x${"11".repeat(32)}`;
    expect((await checkWallets({ POOL_WALLET_PRIVATE_KEY: key }))[0].slice(0, 2)).toEqual(["Base/Celo", false]);
    expect((await checkWallets({ POOL_WALLET_PRIVATE_KEY: key, SCOUT_POOL_WALLET: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A" }))[0].slice(0, 2)).toEqual(["Base/Celo", true]);
  });
});
