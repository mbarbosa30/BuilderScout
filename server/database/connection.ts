import { AsyncLocalStorage } from "node:async_hooks";

export type Statement = { sql: string; params: unknown[] };
export type Result = { columns: string[]; rows: unknown[][]; changes: number };
/** Delivers one protocol message to the database (see cloudflare/database-core.mjs). */
export type Transport = (message: Record<string, unknown>) => Promise<any>;

export class DatabaseError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

export interface Queryable {
  run(sql: string, params?: unknown[]): Promise<Result>;
}

/** One value in, one storable value out. Dates are milliseconds, booleans 0 or 1. */
function encode(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "bigint") return value.toString();
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return value;
}

/** A first-in, first-out lock. */
export class Lock {
  private tail: Promise<void> = Promise.resolve();
  async hold<T>(work: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const previous = this.tail;
    this.tail = new Promise(resolve => { release = resolve; });
    await previous;
    try { return await work(); } finally { release(); }
  }
}

const READ = /^\s*(select|explain|with(?![\s\S]*\b(insert|update|delete|replace)\b))/i;

export class Connection implements Queryable {
  private readonly writer = new Lock();
  private readonly inTransaction = new AsyncLocalStorage<true>();
  constructor(private readonly transport: Transport) {}

  async run(sql: string, params: unknown[] = []): Promise<Result> {
    const message = { op: "query", sql, params: params.map(encode) };
    if (READ.test(sql)) return this.transport(message);
    // Waiting here would deadlock: the open transaction holds the lock.
    if (this.inTransaction.getStore()) throw new DatabaseError("Write through the transaction, not the main connection");
    return this.writer.hold(() => this.transport(message));
  }

  /** All or nothing. Transactions run one at a time, so row locks are not needed. */
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    if (this.inTransaction.getStore()) return Promise.reject(new DatabaseError("Transactions cannot be nested"));
    return this.writer.hold(() => this.inTransaction.run(true, async () => {
      const { version } = await this.transport({ op: "begin" });
      const writes: Statement[] = [];
      const order = new Lock();
      let failed: unknown;
      const tx: Queryable = {
        run: (sql, params = []) => order.hold(async () => {
          if (failed) throw new DatabaseError("The transaction already failed");
          const statement = { sql, params: params.map(encode) };
          try {
            const result = await this.transport({ op: "step", version, writes, ...statement });
            if (!READ.test(sql)) writes.push(statement as Statement);
            return result;
          } catch (error) { failed = error; throw error; }
        }),
      };
      const value = await work(tx);
      // As in Postgres, a failed statement spoils the transaction even if it was caught.
      if (failed) throw failed;
      await this.transport({ op: "commit", version, writes });
      return value;
    }));
  }
}

/** Reaches the Durable Object through the Worker that hosts this container. */
export function httpTransport(url: string): Transport {
  return async message => {
    const response = await fetch(url, { method: "POST", body: JSON.stringify(message) });
    const body = await response.json() as any;
    if (body?.error) throw new DatabaseError(body.error.message, body.error.code);
    return body;
  };
}
