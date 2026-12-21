import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs/promises";
export async function connect(folder) {
  const db = new PGlite({ dataDir: folder, extensions: { pgcrypto } });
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
    async auth({ mode, handle, credential, legacy = null }) {
      const { rows } = await db.query(
        "select public.academy_auth($1,$2,$3,$4) as result",
        [mode, handle, credential, legacy],
      );
      return rows[0].result;
    },
    async rpc(session, command = {}) {
      const { rows } = await db.query(
        "select public.academy_board($1,$2::jsonb) as result",
        [session, JSON.stringify(command)],
      );
      return rows[0].result;
    },
  };
}
