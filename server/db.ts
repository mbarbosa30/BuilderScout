import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@shared/schema";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 30000,
});

pool.on("error", (error) => {
  console.error("[db] Unexpected error on an idle pooled connection:", error.message);
});

export const db = drizzle(pool, { schema });

/** Whether a failed query is likely to succeed after the pool establishes a fresh connection. */
export function isTransientDatabaseError(error: unknown): boolean {
  const transientMessage = /connection (terminated|timeout|refused|reset)|terminating connection|connection.*closed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|statement timeout|lock timeout|57P01|57P02|57014|55P03|0800[136]/i;
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current != null && !seen.has(current)) {
    seen.add(current);
    if (typeof current === "object") {
      const value = current as { message?: unknown; code?: unknown; cause?: unknown };
      const message = typeof value.message === "string" ? value.message : "";
      const code = typeof value.code === "string" ? value.code : "";
      // Replit's PostgreSQL proxy can return protocol code 08P01 when the
      // authentication handshake itself times out during a database restart.
      // Retry only this known transient message, not arbitrary protocol errors.
      if (code === "08P01" && /authentication timed out/i.test(message)) return true;
      if (transientMessage.test(`${message} ${code}`)) return true;
      current = value.cause;
    } else {
      return transientMessage.test(String(current));
    }
  }
  return false;
}

/** A Postgres statement/lock timeout aborts the transaction before it commits. */
export function isDatabaseTransactionTimeout(error: unknown): boolean {
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current != null && !seen.has(current)) {
    seen.add(current);
    if (typeof current === "object") {
      const value = current as { message?: unknown; code?: unknown; cause?: unknown };
      const message = typeof value.message === "string" ? value.message : "";
      const code = typeof value.code === "string" ? value.code : "";
      if (code === "57014" || code === "55P03" || /statement timeout|lock timeout|canceling statement due to statement timeout/i.test(message)) {
        return true;
      }
      current = value.cause;
    } else {
      return /statement timeout|lock timeout/i.test(String(current));
    }
  }
  return false;
}

/**
 * Retry a bounded number of transient connection failures. Callers must only
 * pass idempotent work or transactional work with a compare-and-swap guard.
 */
export async function withDatabaseRetry<T>(
  operation: () => Promise<T>,
  options: { attempts?: number; baseDelayMs?: number; label?: string } = {},
): Promise<T> {
  const attempts = options.attempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 250;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDatabaseError(error) || attempt === attempts) throw error;
      const exponentialDelay = baseDelayMs * Math.pow(2, attempt - 1);
      const delay = exponentialDelay === 0
        ? 0
        : Math.round(exponentialDelay * (0.75 + Math.random() * 0.5));
      console.warn(`[db] ${options.label || "operation"} lost its connection; retrying (${attempt}/${attempts}) in ${delay}ms`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}
