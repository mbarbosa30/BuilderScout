/**
 * The database protocol, independent of where SQLite runs: a Durable Object in
 * production, node:sqlite in tests and local development.
 *
 * A transaction holds nothing open between requests. Each step replays the
 * writes so far, runs one statement, and rolls back; the last step replays them
 * and commits. A client that dies halfway leaves no trace. Every committed
 * write moves the version on, and a transaction only proceeds on the version it
 * started from, so two writers can never both act on the same balance.
 *
 * `store` provides run(sql, params) -> { columns, rows, changes } and
 * atomically(fn), which undoes everything if fn throws.
 */
export const MAX_PARAMS = 100;

class Undo extends Error {
  constructor(result) { super("undo"); this.result = result; }
}

export class ConflictError extends Error {
  constructor() {
    super("could not serialize access: the data changed during this transaction");
    this.code = "40001";
  }
}

export function prepareStore(store) {
  store.run("CREATE TABLE IF NOT EXISTS _version (id INTEGER PRIMARY KEY CHECK (id = 1), n INTEGER NOT NULL)", []);
  store.run("INSERT OR IGNORE INTO _version (id, n) VALUES (1, 0)", []);
}

const version = (store) => store.run("SELECT n FROM _version WHERE id = 1", []).rows[0][0];
const advance = (store) => store.run("UPDATE _version SET n = n + 1 WHERE id = 1", []);

/** SQLite here allows 100 bound values, so larger lists travel as one JSON value. */
export function packParams(sql, params) {
  if (params.length <= MAX_PARAMS) return { sql, params };
  let index = 0;
  let out = "";
  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];
    if (char === "'" || char === '"' || char === "`") {
      const end = sql.indexOf(char, i + 1);
      if (end < 0) throw new Error("Unclosed quote in SQL");
      out += sql.slice(i, end + 1);
      i = end;
    } else if (char === "?") {
      out += `json_extract(?1,'$[${index}]')`;
      index += 1;
    } else out += char;
  }
  if (index !== params.length) throw new Error(`SQL has ${index} placeholders for ${params.length} values`);
  return { sql: out, params: [JSON.stringify(params)] };
}

function execute(store, { sql, params = [] }) {
  const packed = packParams(sql, params);
  return store.run(packed.sql, packed.params);
}

export function handle(store, message) {
  if (message.op === "query") {
    return store.atomically(() => {
      const result = execute(store, message);
      if (result.changes > 0) advance(store);
      return result;
    });
  }
  if (message.op === "begin") return { version: version(store) };
  if (message.op !== "step" && message.op !== "commit") throw new Error(`Unknown operation: ${message.op}`);

  const replay = () => {
    if (version(store) !== message.version) throw new ConflictError();
    for (const write of message.writes) execute(store, write);
  };
  if (message.op === "commit") {
    if (message.writes.length === 0) return { committed: true };
    return store.atomically(() => { replay(); advance(store); return { committed: true }; });
  }
  try {
    store.atomically(() => { replay(); throw new Undo(execute(store, message)); });
  } catch (error) {
    if (error instanceof Undo) return error.result;
    throw error;
  }
}
