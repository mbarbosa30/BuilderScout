import { DurableObject } from "cloudflare:workers";
import { containerEnv, isLive, missingRequired } from "./env.mjs";

const PORT = 5000;
const PREVIEW_IDLE_MS = 10 * 60 * 1000;
const LIVE_IDLE_MS = 60 * 60 * 1000;
const READY_TIMEOUT_MS = 60 * 1000;
// The app waits up to two minutes for a running payout before it exits.
const STOP_TIMEOUT_MS = 130 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fingerprint(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Exactly one of these exists, so exactly one copy of the app (and its payout workers) runs. */
export class BuilderScoutContainer extends DurableObject {
  starting = null;
  ready = false;

  async ensureReady() {
    if (this.ready && this.ctx.container.running) return;
    this.ready = false;
    this.starting ??= this.boot().finally(() => { this.starting = null; });
    await this.starting;
  }

  async boot() {
    const { container, storage } = this.ctx;
    const env = containerEnv(this.env);
    const wanted = await fingerprint(env);

    // A container keeps the settings it started with. After a deploy or a
    // secret change this object restarts, notices, and replaces it.
    if (container.running && (await storage.get("env")) !== wanted) await this.stop();

    if (!container.running) {
      await storage.put("env", wanted);
      container.start({ env, enableInternet: true });
    }
    this.watch();
    await container.setInactivityTimeout(isLive(this.env) ? LIVE_IDLE_MS : PREVIEW_IDLE_MS);

    const deadline = Date.now() + READY_TIMEOUT_MS;
    let last = "no response";
    while (Date.now() < deadline) {
      try {
        const res = await container.getTcpPort(PORT).fetch("http://container/healthz", { signal: AbortSignal.timeout(5000) });
        await res.body?.cancel();
        if (res.ok) { this.ready = true; return; }
        last = `health check returned ${res.status}`;
      } catch (error) {
        last = error instanceof Error ? error.message : String(error);
      }
      await sleep(500);
    }
    throw new Error(`App did not become ready: ${last}`);
  }

  async stop() {
    const { container } = this.ctx;
    const exited = container.monitor().catch(() => {});
    container.signal(15);
    await Promise.race([exited, sleep(STOP_TIMEOUT_MS)]);
    if (container.running) await container.destroy();
  }

  watch() {
    this.ctx.waitUntil(
      this.ctx.container.monitor()
        .then(() => console.log("App stopped"))
        .catch((error) => console.error("App crashed:", error))
        .finally(() => { this.ready = false; }),
    );
  }

  /** Called by the cron trigger so in-process schedulers keep running. */
  async keepAlive() {
    await this.ensureReady();
  }

  async fetch(request) {
    await this.ensureReady();
    return this.ctx.container.getTcpPort(PORT).fetch(request);
  }
}

const app = (env) => env.BUILDER_SCOUT.get(env.BUILDER_SCOUT.idFromName("builderscout"), { locationHint: "weur" });

/** The app sees plain HTTP, so tell it the real scheme, host and visitor address. */
export function toAppRequest(request) {
  const url = new URL(request.url);
  url.protocol = "http:";
  const forwarded = new Request(url, request);
  forwarded.headers.set("X-Forwarded-Proto", "https");
  forwarded.headers.set("X-Forwarded-Host", url.host);
  forwarded.headers.set("X-Forwarded-For", request.headers.get("CF-Connecting-IP") ?? "0.0.0.0");
  return forwarded;
}

const unavailable = (message) =>
  new Response(message, { status: 503, headers: { "Retry-After": "30", "Cache-Control": "no-store" } });

export default {
  async fetch(request, env, ctx) {
    const missing = missingRequired(env);
    if (missing.length > 0) return unavailable(`Not configured yet. Missing secrets: ${missing.join(", ")}`);

    // Built files have content hashes in their names, so the edge can keep them.
    const cacheable = request.method === "GET" && new URL(request.url).pathname.startsWith("/assets/");
    if (cacheable) {
      const hit = await caches.default.match(request);
      if (hit) return hit;
    }

    let response;
    try {
      response = await app(env).fetch(toAppRequest(request));
    } catch (error) {
      console.error("Request failed:", error);
      return unavailable("BuilderScout is starting. Try again in a few seconds.");
    }

    const immutable = response.headers.get("Cache-Control")?.includes("immutable");
    if (cacheable && response.status === 200 && immutable) ctx.waitUntil(caches.default.put(request, response.clone()));
    if (isLive(env)) return response;

    const preview = new Response(response.body, response);
    preview.headers.set("X-Robots-Tag", "noindex");
    return preview;
  },

  async scheduled(_event, env, ctx) {
    // A preview has no background work, so let it sleep.
    if (isLive(env) && missingRequired(env).length === 0) ctx.waitUntil(app(env).keepAlive());
  },
};
