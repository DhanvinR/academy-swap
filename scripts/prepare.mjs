import { writeFile, readFile } from "node:fs/promises";
const { url, publishableKey } = JSON.parse(
  await readFile("./docs/connection.json", "utf8"),
);
if (
  (url || publishableKey) &&
  (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey))
)
  throw Error(
    "Use only the Supabase project URL and public sb_publishable_ key.",
  );
await writeFile("docs/.nojekyll", "");
