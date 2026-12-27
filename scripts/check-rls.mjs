#!/usr/bin/env node
// Static guard: every table created in schema `public` by a migration must also enable RLS.
// The pgTAP suite (supabase/tests) checks the same rule against a live database.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../supabase/migrations", import.meta.url));
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(dir, f), "utf8"))
  .join("\n")
  .replace(/--.*$/gm, "");

const created = new Set(
  [...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_][a-z0-9_]*)/gi)].map((m) => m[1]),
);
const secured = new Set(
  [...sql.matchAll(/alter\s+table\s+public\.([a-z_][a-z0-9_]*)\s+enable\s+row\s+level\s+security/gi)].map((m) => m[1]),
);

const missing = [...created].filter((t) => !secured.has(t));
if (missing.length > 0) {
  console.error(`Tables without RLS: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`rls ok: ${created.size} public tables, all with RLS enabled`);
