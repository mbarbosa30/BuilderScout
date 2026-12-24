/**
 * Lightweight in-memory health tracking for scheduled drivers.
 *
 * Each driver records start/success/failure. We expose a snapshot via
 * /api/admin/system-health for the System → Settings widget.
 *
 * `scheduleDriver` is the canonical entry point: it wraps a periodic
 * function with try/catch and exponential backoff so an unhandled
 * rejection can never crash the Node process.
 */

import { isShuttingDown, trackJob } from "../lifecycle";

export type DriverStatus =
  | "idle"
  | "healthy"
  | "degraded"
  | "unhealthy"
  | "disabled";

export interface DriverState {
  name: string;
  status: DriverStatus;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  lastError: string | null;
  failureStreak: number;
  successCount24h: number;
  failureCount24h: number;
  totalRuns: number;
  lastDurationMs: number | null;
  disabledReason: string | null;
}

interface RunEvent {
  driver: string;
  ok: boolean;
  at: number;
}

const drivers = new Map<string, DriverState>();
const events: RunEvent[] = [];
const EVENT_RETENTION_MS = 24 * 60 * 60 * 1000;
const MAX_EVENTS = 5000;

function conciseError(error: unknown): string {
  let current: unknown = error;
  let fallback = error instanceof Error ? error.message : String(error);
  const seen = new Set<unknown>();
  while (current != null && !seen.has(current)) {
    seen.add(current);
    if (typeof current !== "object") break;
    const value = current as { message?: unknown; code?: unknown; cause?: unknown };
    const message = typeof value.message === "string" ? value.message : "";
    const code = typeof value.code === "string" ? value.code : "";
    if (message && !message.startsWith("Failed query:")) {
      fallback = `${code ? `[${code}] ` : ""}${message}`;
    }
    current = value.cause;
  }
  return fallback.slice(0, 600);
}

function now(): number {
  return Date.now();
}

function pruneEvents(): void {
  const cutoff = now() - EVENT_RETENTION_MS;
  while (events.length > 0 && events[0].at < cutoff) events.shift();
  while (events.length > MAX_EVENTS) events.shift();
}

function ensureDriver(name: string): DriverState {
  let d = drivers.get(name);
  if (!d) {
    d = {
      name,
      status: "idle",
      lastSuccessAt: null,
      lastFailureAt: null,
      lastError: null,
      failureStreak: 0,
      successCount24h: 0,
      failureCount24h: 0,
      totalRuns: 0,
      lastDurationMs: null,
      disabledReason: null,
    };
    drivers.set(name, d);
  }
  return d;
}

function recountWindow(d: DriverState): void {
  const cutoff = now() - EVENT_RETENTION_MS;
  let s = 0;
  let f = 0;
  for (const e of events) {
    if (e.at < cutoff) continue;
    if (e.driver !== d.name) continue;
    if (e.ok) s++;
    else f++;
  }
  d.successCount24h = s;
  d.failureCount24h = f;
}

function recomputeStatus(d: DriverState): void {
  if (d.disabledReason) {
    d.status = "disabled";
    return;
  }
  if (d.totalRuns === 0) {
    d.status = "idle";
    return;
  }
  if (d.failureStreak === 0) {
    d.status = "healthy";
    return;
  }
  if (d.failureStreak >= 5) {
    d.status = "unhealthy";
    return;
  }
  d.status = "degraded";
}

export function recordSuccess(name: string, durationMs?: number): void {
  pruneEvents();
  const d = ensureDriver(name);
  d.lastSuccessAt = now();
  if (durationMs !== undefined) d.lastDurationMs = durationMs;
  d.failureStreak = 0;
  d.lastError = null;
  d.totalRuns += 1;
  events.push({ driver: name, ok: true, at: now() });
  recountWindow(d);
  recomputeStatus(d);
}

export function recordFailure(name: string, error: unknown): void {
  pruneEvents();
  const d = ensureDriver(name);
  d.lastFailureAt = now();
  d.failureStreak += 1;
  d.totalRuns += 1;
  d.lastError = error instanceof Error ? error.message : String(error);
  events.push({ driver: name, ok: false, at: now() });
  recountWindow(d);
  recomputeStatus(d);
}

export function markDisabled(name: string, reason: string): void {
  const d = ensureDriver(name);
  d.disabledReason = reason;
  recomputeStatus(d);
}

export function clearDisabled(name: string): void {
  const d = ensureDriver(name);
  d.disabledReason = null;
  recomputeStatus(d);
}

export function getHealth(): DriverState[] {
  pruneEvents();
  const all = Array.from(drivers.values());
  for (const d of all) recountWindow(d);
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

export interface ScheduleOptions {
  intervalMs: number;
  initialDelayMs?: number;
  disabled?: boolean;
  disabledReason?: string;
  /** Cap for backoff delay between retries when failures pile up. Default 1h. */
  maxBackoffMs?: number;
  /** Multiplier base for exponential backoff. Default 2. */
  backoffBase?: number;
  /** Source label for log lines. Default = name. */
  logSource?: string;
}

/**
 * Schedule a driver function on a recurring interval with crash-safe
 * try/catch and exponential backoff on failures.
 *
 * The driver function is awaited; an unhandled rejection inside it is
 * caught and recorded as a failure rather than crashing the process.
 */
export function scheduleDriver(
  name: string,
  fn: () => Promise<void>,
  opts: ScheduleOptions,
): void {
  if (opts.disabled) {
    markDisabled(name, opts.disabledReason || "disabled at startup");
    console.log(
      `[${opts.logSource || name}] driver disabled: ${opts.disabledReason || "no reason given"}`,
    );
    return;
  }

  // Default cap = max(8 × interval, 1h). This lets long-period drivers
  // (4h/24h) actually back off to multiples of their base interval
  // instead of being clamped to 1h flat.
  const maxBackoff = opts.maxBackoffMs ?? Math.max(opts.intervalMs * 8, 60 * 60 * 1000);
  const backoffBase = opts.backoffBase ?? 2;

  const tick = async () => {
    // A driver may be disabled after startup when an optional provider is not
    // provisioned. Stop its schedule cleanly rather than continuing to emit
    // the same known failure on every interval.
    if (ensureDriver(name).disabledReason || isShuttingDown()) return;
    const start = Date.now();
    let ok = false;
    try {
      await trackJob(fn);
      ok = true;
      recordSuccess(name, Date.now() - start);
    } catch (err) {
      recordFailure(name, err);
      const d = ensureDriver(name);
      const msg = err instanceof Error ? err.message : String(err);
      const level = d.failureStreak >= 5 ? "ERROR" : "warn";
      console.error(
        `[${opts.logSource || name}] ${level} tick failed (streak=${d.failureStreak}): ${conciseError(err) || msg}`,
      );
    }

    const d = ensureDriver(name);
    let next = opts.intervalMs;
    if (!ok && d.failureStreak > 0) {
      const factor = Math.pow(backoffBase, Math.min(d.failureStreak, 6));
      const backoff = Math.min(opts.intervalMs * factor, maxBackoff);
      next = Math.max(opts.intervalMs, backoff);
    }
    setTimeout(tick, next);
  };

  setTimeout(tick, opts.initialDelayMs ?? 0);
}

/**
 * Run a function once, recording success/failure into the named driver.
 * Returns null on failure (the error is logged + recorded; never re-thrown).
 *
 * Use this for sub-driver tracking inside a parent driver tick — e.g. the
 * X-follower refresh inside the builder-snapshot cycle.
 */
export async function runWithTracking<T>(
  name: string,
  fn: () => Promise<T>,
): Promise<T | null> {
  const d = ensureDriver(name);
  if (d.disabledReason) {
    return null;
  }
  const start = Date.now();
  try {
    const result = await fn();
    recordSuccess(name, Date.now() - start);
    return result;
  } catch (err) {
    recordFailure(name, err);
    console.error(`[${name}] one-shot failed: ${conciseError(err)}`);
    return null;
  }
}

/** Process-wide guard so a stray rejection cannot kill the server. */
export function installProcessGuards(): void {
  process.on("unhandledRejection", (reason) => {
    console.error("[process] unhandledRejection:", reason);
  });
  process.on("uncaughtException", (err) => {
    console.error("[process] uncaughtException:", err);
  });
}
