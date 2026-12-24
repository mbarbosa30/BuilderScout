import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("cloudflare:workers", () => ({
  DurableObject: class { ctx: any; env: any; constructor(ctx: any, env: any) { this.ctx = ctx; this.env = env; } },
}));
// @ts-expect-error plain JS Worker entry
import worker, { BuilderScoutContainer, toAppRequest } from "../cloudflare/worker.mjs";

const secrets = { DATABASE_URL: "pg", SESSION_SECRET: "s", ALCHEMY_API_KEY: "a", POOL_WALLET_PRIVATE_KEY: "k" };

function fakeHost() {
  const store = new Map<string, unknown>();
  let exit = () => {};
  const container = {
    running: false,
    starts: [] as any[],
    signals: [] as number[],
    start(options: any) {
      if (container.running) throw new Error("already running");
      container.running = true;
      container.starts.push(options);
    },
    monitor: () => new Promise<void>(resolve => { const before = exit; exit = () => { before(); resolve(); }; }),
    signal(n: number) { container.signals.push(n); container.running = false; exit(); },
    destroy: vi.fn(async () => { container.running = false; }),
    setInactivityTimeout: vi.fn(async () => {}),
    getTcpPort: () => ({ fetch: vi.fn(async () => new Response("ok")) }),
  };
  const storage = { get: async (k: string) => store.get(k), put: async (k: string, v: unknown) => void store.set(k, v) };
  return { container, ctx: { container, storage, waitUntil: () => {} } };
}

describe("container host", () => {
  let host: ReturnType<typeof fakeHost>;
  beforeEach(() => { host = fakeHost(); });
  const open = (env: object) => new BuilderScoutContainer(host.ctx, env);

  it("starts one copy for simultaneous requests", async () => {
    const app = open({ ...secrets, APP_MODE: "live" });
    await Promise.all([1, 2, 3].map(() => app.fetch(new Request("http://x/"))));
    expect(host.container.starts).toHaveLength(1);
    expect(host.container.starts[0]).toMatchObject({ enableInternet: true, env: { BACKGROUND_JOBS: "on", POOL_WALLET_PRIVATE_KEY: "k" } });
  });

  it("keeps the running copy when a restart changes nothing", async () => {
    await open(secrets).keepAlive();
    await open(secrets).keepAlive();
    expect(host.container.starts).toHaveLength(1);
  });

  it("stops the old copy before starting one with new settings", async () => {
    await open(secrets).keepAlive();
    await open({ ...secrets, APP_MODE: "live" }).keepAlive();
    expect(host.container.signals).toEqual([15]);
    expect(host.container.starts.map(s => s.env.BACKGROUND_JOBS)).toEqual(["off", "on"]);
  });

  it("starts again after the app exits", async () => {
    const app = open(secrets);
    await app.keepAlive();
    host.container.running = false;
    await app.keepAlive();
    expect(host.container.starts).toHaveLength(2);
  });
});

describe("worker", () => {
  const appFetch = vi.fn(async (_request: Request) => new Response("page"));
  const keepAlive = vi.fn(async () => {});
  const BUILDER_SCOUT = { idFromName: (n: string) => n, get: () => ({ fetch: appFetch, keepAlive }) };
  const ctx = { waitUntil: vi.fn() };
  beforeEach(() => { appFetch.mockClear(); keepAlive.mockClear(); });

  it("passes on the real host, scheme and visitor, ignoring spoofed values", () => {
    const out = toAppRequest(new Request("https://builderscout.ai/a?b=1", { headers: { "CF-Connecting-IP": "1.2.3.4", "X-Forwarded-For": "9.9.9.9" } }));
    expect(out.url).toBe("http://builderscout.ai/a?b=1");
    expect(out.headers.get("x-forwarded-for")).toBe("1.2.3.4");
    expect(out.headers.get("x-forwarded-proto")).toBe("https");
  });

  it("names missing secrets instead of starting", async () => {
    const res = await worker.fetch(new Request("https://x/"), { BUILDER_SCOUT }, ctx);
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("DATABASE_URL");
    expect(appFetch).not.toHaveBeenCalled();
  });

  it("hides previews from search engines, not the live site", async () => {
    const get = (mode: string) => worker.fetch(new Request("https://x/"), { ...secrets, BUILDER_SCOUT, APP_MODE: mode }, ctx);
    expect((await get("preview")).headers.get("x-robots-tag")).toBe("noindex");
    expect((await get("live")).headers.get("x-robots-tag")).toBeNull();
  });

  it("is kept awake by cron only when live", async () => {
    await worker.scheduled({}, { ...secrets, BUILDER_SCOUT, APP_MODE: "preview" }, ctx);
    expect(keepAlive).not.toHaveBeenCalled();
    await worker.scheduled({}, { ...secrets, BUILDER_SCOUT, APP_MODE: "live" }, ctx);
    expect(keepAlive).toHaveBeenCalledOnce();
  });
});
