#!/usr/bin/env node
// Fails CI unless public signup is disabled in supabase/config.toml (R6.5).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../supabase/config.toml", import.meta.url));
const lines = readFileSync(path, "utf8").split(/\r?\n/);

/** @type {Map<string, Map<string, string>>} */
const sections = new Map([["", new Map()]]);
let current = "";
for (const raw of lines) {
  const line = raw.replace(/#.*$/, "").trim();
  if (!line) continue;
  const header = /^\[([^\]]+)\]$/.exec(line);
  if (header?.[1]) {
    current = header[1].trim();
    if (!sections.has(current)) sections.set(current, new Map());
    continue;
  }
  const kv = /^([A-Za-z0-9_]+)\s*=\s*(.+)$/.exec(line);
  if (kv?.[1] && kv[2] !== undefined) sections.get(current)?.set(kv[1], kv[2].trim());
}

const required = [
  ["auth", "enable_signup", "false"],
  ["auth", "enable_anonymous_sign_ins", "false"],
  ["auth.email", "enable_signup", "false"],
];

const failures = required.filter(([section, key, value]) => sections.get(section)?.get(key) !== value);
if (failures.length > 0) {
  for (const [section, key, value] of failures) console.error(`supabase/config.toml: [${section}] ${key} must be ${value}`);
  process.exit(1);
}
console.log("auth config ok: public signup disabled");
