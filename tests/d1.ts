import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { D1Database } from "@cloudflare/workers-types";

/** Runs the real migration and SQL in memory behind the parts of D1 we use. */
export function testDb() {
  const sqlite = new Database(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_links.sql", import.meta.url), "utf8"));
  const prepare = (sql: string) => {
    let args: (string | number)[] = [];
    const statement = {
      bind: (...values: (string | number)[]) => ((args = values), statement),
      first: async () => sqlite.query(sql).get(...args),
      all: async () => ({ results: sqlite.query(sql).all(...args) }),
      run: async () => sqlite.query(sql).run(...args),
    };
    return statement;
  };
  const batch = async (list: { run: () => Promise<unknown> }[]) => {
    for (const statement of list) await statement.run();
  };
  return { sqlite, db: { prepare, batch } as unknown as D1Database };
}
