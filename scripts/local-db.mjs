import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs/promises";
export async function connect(folder) {
  const db = new PGlite(folder);
  await db.exec(`do $$ begin
  if not exists (select from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select from pg_roles where rolname='authenticated') then create role authenticated; end if;
 end $$;`);
  await db.exec(
    await fs.readFile(
      new URL("../database/setup.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec("set role anon");
  return {
    db,
    async rpc(code, command = {}) {
      const { rows } = await db.query(
        "select public.academy_swap($1,$2::jsonb) as result",
        [code, JSON.stringify(command)],
      );
      return rows[0].result;
    },
  };
}
