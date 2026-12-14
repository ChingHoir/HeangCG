/**
 * Run the database tests (RLS, RPCs) against a throwaway PostgreSQL database.
 *
 *   TEST_DATABASE_URL=postgres://postgres@localhost:5432/quiz_test npm run test:db
 *
 * The database must be empty: the script installs a small stand-in for the
 * Supabase `auth` schema, applies every migration, then runs
 * supabase/tests/rls.test.sql inside a rolled-back transaction.
 * Never point this at your real Supabase project.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.error("Set TEST_DATABASE_URL to an empty PostgreSQL database (not your Supabase project).");
  process.exit(1);
}
if (/supabase\.(co|com)/.test(url)) {
  console.error("Refusing to run against a hosted Supabase database.");
  process.exit(1);
}

const migrations = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => `supabase/migrations/${f}`);
const files = ["supabase/tests/supabase-stub.sql", ...migrations, "supabase/tests/rls.test.sql"];

for (const file of files) {
  const result = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-q", "-f", file], { encoding: "utf8" });
  const notices = (result.stderr ?? "")
    .split(/\r?\n/)
    .filter((l) => l.includes("NOTICE:"))
    .map((l) => l.replace(/^.*NOTICE:\s+/, ""));
  if (file.endsWith("rls.test.sql")) for (const n of notices) console.log(n);
  if (result.status !== 0) {
    console.error(`\n${file} failed:\n${(result.stderr ?? "").split(/\r?\n/).filter((l) => !l.includes("NOTICE:")).join("\n")}`);
    process.exit(1);
  }
}
console.log("\nAll database tests passed.");
