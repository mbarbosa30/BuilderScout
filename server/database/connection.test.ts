import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error plain JS module shared with the Worker
import { handle, prepareStore } from "../../cloudflare/database-core.mjs";
import { Connection, DatabaseError, httpTransport, type Transport } from "./connection";

function localTransport(): Transport {
  const file = new DatabaseSync(":memory:");
  const store = {
    run(sql: string, params: any[]) {
      const count = () => (file.prepare("SELECT total_changes() AS n").get() as any).n;
      const before = count();
      const statement = file.prepare(sql);
      const columns = statement.columns().map((c: any) => c.name);
      (statement as any).setReturnArrays(true);
      const rows = statement.all(...params) as any;
      return { columns, rows, changes: count() - before };
    },
    atomically(fn: () => unknown) {
      file.exec("SAVEPOINT s");
      try { const value = fn(); file.exec("RELEASE s"); return value; }
      catch (error) { file.exec("ROLLBACK TO s; RELEASE s"); throw error; }
    },
  };
  prepareStore(store);
  return async message => {
    // Copy through JSON, as the network does.
    try { return JSON.parse(JSON.stringify(handle(store, JSON.parse(JSON.stringify(message))))); }
    catch (error: any) { throw new DatabaseError(error.message, error.code); }
  };
}

// Set DATABASE_TEST_URL to run the same tests against Cloudflare's own runtime.
const url = process.env.DATABASE_TEST_URL;

describe("database connection", () => {
  let transport: Transport;
  let db: Connection;
  beforeEach(async () => {
    transport = url ? httpTransport(`${url}/${Math.random()}`) : localTransport();
    db = new Connection(transport);
    await db.run("CREATE TABLE balances (user TEXT PRIMARY KEY, amount REAL NOT NULL CHECK (amount >= 0))");
    await db.run("CREATE TABLE payouts (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT, amount REAL)");
    await db.run("INSERT INTO balances VALUES (?, ?)", ["ana", 100]);
  });
  const amount = async () => (await db.run("SELECT amount FROM balances WHERE user = 'ana'")).rows[0][0];

  const withdraw = (via: Connection, value: number) => via.transaction(async tx => {
    const { rows } = await tx.run("SELECT amount FROM balances WHERE user = ?", ["ana"]);
    if ((rows[0][0] as number) < value) throw new Error("Insufficient balance");
    await tx.run("UPDATE balances SET amount = amount - ? WHERE user = ?", [value, "ana"]);
    return (await tx.run("INSERT INTO payouts (user, amount) VALUES (?, ?) RETURNING id", ["ana", value])).rows[0][0];
  });

  it("never pays out more than the balance when requests race", async () => {
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => withdraw(db, 30)));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(3);
    expect(await amount()).toBe(10);
    expect((await db.run("SELECT count(*), max(id) FROM payouts")).rows[0]).toEqual([3, 3]);
  });

  it("stays correct even if a second copy of the app is running", async () => {
    const other = new Connection(transport);
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => withdraw(i % 2 ? db : other, 30)));
    const paid = results.filter(r => r.status === "fulfilled").length;
    expect(paid).toBeLessThanOrEqual(3);
    expect(await amount()).toBe(100 - paid * 30);
    expect((await db.run("SELECT count(*) FROM payouts")).rows[0][0]).toBe(paid);
  });

  it("sees its own writes, hides them from others, and undoes them on failure", async () => {
    await expect(db.transaction(async tx => {
      await tx.run("UPDATE balances SET amount = 1");
      expect((await tx.run("SELECT amount FROM balances")).rows[0][0]).toBe(1);
      expect(await amount()).toBe(100);
      throw new Error("stop");
    })).rejects.toThrow("stop");
    expect(await amount()).toBe(100);
  });

  it("does not commit after a statement failed, even if the error was caught", async () => {
    await expect(db.transaction(async tx => {
      await tx.run("INSERT INTO payouts (user, amount) VALUES ('ana', 5)");
      await tx.run("UPDATE balances SET amount = -1").catch(() => {});
    })).rejects.toThrow(/CHECK/);
    expect((await db.run("SELECT count(*) FROM payouts")).rows[0][0]).toBe(0);
  });

  it("refuses writes that bypass the open transaction instead of hanging", async () => {
    await expect(db.transaction(() => db.run("DELETE FROM payouts"))).rejects.toThrow(/through the transaction/);
    expect(await withdraw(db, 1)).toBe(1);
  });

  it("stores more than 100 values in one statement, quotes included", async () => {
    const users = Array.from({ length: 150 }, (_, i) => [`it's "u${i}" ?`, i]);
    await db.run(`INSERT INTO balances (user, amount) VALUES ${users.map(() => "(?, ?)").join(", ")}`, users.flat());
    const { rows } = await db.run("SELECT user, amount FROM balances WHERE amount = 149");
    expect(rows).toEqual([[`it's "u149" ?`, 149]]);
  });

  it("round-trips dates, booleans, JSON and null", async () => {
    const at = new Date("2026-12-24T16:00:00.123Z");
    await db.run("CREATE TABLE kinds (a, b, c, d)");
    await db.run("INSERT INTO kinds VALUES (?, ?, ?, ?)", [at, true, { x: ["é"] }, null]);
    expect((await db.run("SELECT * FROM kinds")).rows).toEqual([[at.getTime(), 1, '{"x":["é"]}', null]]);
  });
});
