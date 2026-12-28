#!/usr/bin/env node
// Zero-dummy-data guard: seed.sql may only contain structural rows (taxonomy, limits, scanner queries).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const allowed = new Set(["narrative_categories", "platform_limits", "scan_targets"]);
const sql = readFileSync(fileURLToPath(new URL("../supabase/seed.sql", import.meta.url)), "utf8")
  .replace(/--.*$/gm, "");

const offenders = [];
for (const match of sql.matchAll(/\b(?:insert\s+into|copy|update)\s+(?:public\.)?"?([a-z_]+)"?/gi)) {
  const table = match[1]?.toLowerCase() ?? "";
  if (!allowed.has(table)) offenders.push(table);
}

if (offenders.length > 0) {
  console.error(`seed.sql writes to non-structural tables: ${[...new Set(offenders)].join(", ")}`);
  process.exit(1);
}
console.log("seed ok: structural rows only");
