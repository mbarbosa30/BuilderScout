import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@shared/schema";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

export const db = drizzle(pool, { schema });

/** Whether a failed query is likely to succeed after the pool establishes a fresh connection. */
export function isTransientDatabaseError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /connection (terminated|timeout|refused|reset)|terminating connection|connection.*closed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|57P01|57P02|0800[136]/i.test(message);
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
  const baseDelayMs = options.baseDelayMs ?? 150;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDatabaseError(error) || attempt === attempts) throw error;
      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      console.warn(`[db] ${options.label || "operation"} lost its connection; retrying (${attempt}/${attempts}) in ${delay}ms`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}
