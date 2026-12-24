import { DurableObject } from "cloudflare:workers";
import { handle, prepareStore } from "./database-core.mjs";

/** BuilderScout's database: SQLite inside Cloudflare, with 30 days of point-in-time recovery. */
export class BuilderScoutDatabase extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const { sql } = ctx.storage;
    this.store = {
      run(text, params) {
        const before = sql.exec("SELECT total_changes()").raw().next().value[0];
        const cursor = sql.exec(text, ...params);
        const rows = [...cursor.raw()];
        const after = sql.exec("SELECT total_changes()").raw().next().value[0];
        return { columns: cursor.columnNames, rows, changes: after - before };
      },
      atomically: (fn) => ctx.storage.transactionSync(fn),
    };
    prepareStore(this.store);
  }

  async fetch(request) {
    try {
      return Response.json(handle(this.store, await request.json()));
    } catch (error) {
      return Response.json({ error: { message: String(error?.message ?? error), code: error?.code } }, { status: 400 });
    }
  }
}
