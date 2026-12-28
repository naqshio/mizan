#!/usr/bin/env node
// Zero-dummy-data guard for supabase/seed.sql.
// - Structural tables (taxonomy, limits, scanner queries) may be seeded freely.
// - Starter verdicts and courses may be seeded only as private drafts for scholar review: the
//   statement must set status 'draft' and must not set any publication or auto-reply column.
// - Every other table (events, replies, alerts, scholars, sources, runs, metrics) is forbidden.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const structural = new Set(["narrative_categories", "platform_limits", "scan_targets"]);
const draftOnly = new Set(["verified_claims", "courses", "lessons"]);
const forbiddenColumns = /\b(published_at|approved_by|auto_reply_enabled|content_hash)\b/i;

const raw = readFileSync(fileURLToPath(new URL("../supabase/seed.sql", import.meta.url)), "utf8");
// Remove dollar-quoted bodies first (content may contain "--" or ";"), then comments.
const sql = raw.replace(/\$([a-z]*)\$[\s\S]*?\$\1\$/gi, "''").replace(/--.*$/gm, "");

const failures = [];
for (const statement of sql.split(";")) {
  const match = /\b(?:insert\s+into|copy|update|delete\s+from)\s+(?:public\.)?"?([a-z_]+)"?/i.exec(statement);
  if (!match) continue;
  const table = (match[1] ?? "").toLowerCase();
  if (structural.has(table)) continue;
  if (!draftOnly.has(table)) {
    failures.push(`${table}: not allowed in seed.sql`);
    continue;
  }
  if (!/^\s*insert\s+into/i.test(statement.trim())) failures.push(`${table}: only inserts are allowed`);
  if (forbiddenColumns.test(statement)) failures.push(`${table}: sets a publication or auto-reply column`);
  if (/'(published|in_review)'/i.test(statement)) failures.push(`${table}: uses a non-draft status`);
  if (table !== "lessons" && !/'draft'/.test(statement)) failures.push(`${table}: must insert status 'draft'`);
  if (table === "lessons" && !/status\s*=\s*'draft'/i.test(statement)) failures.push("lessons: must attach only to draft courses");
}

if (failures.length > 0) {
  for (const f of failures) console.error(`seed.sql: ${f}`);
  process.exit(1);
}
console.log("seed ok: structural rows and private drafts only");
