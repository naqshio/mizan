#!/usr/bin/env node
// One-time, idempotent Super Admin bootstrap (R6.6). Never exposed as a route.
//
//   SUPABASE_URL=https://<ref>.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=... \
//   SUPER_ADMIN_EMAIL=iamhamzamehraz@gmail.com \
//   SUPER_ADMIN_NAME="Hamza Mehraz" \
//   node scripts/bootstrap-super-admin.mjs
//
// Prints a generated temporary password once. The account must change it at first sign-in.
import { randomBytes } from "node:crypto";

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const fullName = process.env.SUPER_ADMIN_NAME?.trim() || "Super Admin";

function fail(message) {
  console.error(`bootstrap: ${message}`);
  process.exit(1);
}

if (!url || !/^https?:\/\//.test(url)) fail("SUPABASE_URL is missing or invalid");
if (!key) fail("SUPABASE_SERVICE_ROLE_KEY is missing");
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("SUPER_ADMIN_EMAIL is missing or invalid");

const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };

async function call(path, init = {}) {
  const res = await fetch(`${url}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  return { ok: res.ok, status: res.status, body };
}

function generatePassword() {
  // 24 chars from a URL-safe alphabet plus guaranteed character classes.
  return `${randomBytes(18).toString("base64url")}Aa9`;
}

async function findAuthUserByEmail(target) {
  for (let page = 1; page <= 50; page += 1) {
    const res = await call(`/auth/v1/admin/users?page=${page}&per_page=100`);
    if (!res.ok) fail(`listing users failed (${res.status})`);
    const users = res.body?.users ?? [];
    const match = users.find((u) => u.email?.toLowerCase() === target);
    if (match) return match;
    if (users.length < 100) return null;
  }
  return null;
}

const existingAdmins = await call(`/rest/v1/profiles?role=eq.super_admin&select=id,email`);
if (!existingAdmins.ok) fail(`reading profiles failed (${existingAdmins.status}); have the migrations been applied?`);
const others = existingAdmins.body.filter((p) => p.email.toLowerCase() !== email);
if (others.length > 0) fail("a different super admin already exists; refusing to create another");
if (existingAdmins.body.length === 1) {
  console.log(`bootstrap: super admin ${email} already exists; nothing to do`);
  process.exit(0);
}

let password = null;
let user = await findAuthUserByEmail(email);
if (!user) {
  password = generatePassword();
  const created = await call(`/auth/v1/admin/users`, {
    method: "POST",
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: fullName } }),
  });
  if (!created.ok) fail(`creating auth user failed (${created.status}): ${created.body?.msg ?? "unknown error"}`);
  user = created.body;
}

const profile = await call(`/rest/v1/profiles`, {
  method: "POST",
  headers: { prefer: "resolution=merge-duplicates,return=minimal" },
  body: JSON.stringify({ id: user.id, role: "super_admin", full_name: fullName, email, must_change_password: true }),
});
if (!profile.ok) fail(`creating profile failed (${profile.status})`);

await call(`/rest/v1/audit_log`, {
  method: "POST",
  headers: { prefer: "return=minimal" },
  body: JSON.stringify({ actor_id: user.id, action: "bootstrap_super_admin", entity: "profiles", entity_id: user.id }),
});

console.log(`bootstrap: super admin ready for ${email}`);
if (password) {
  console.log("bootstrap: temporary password (shown once, change it at first sign-in):");
  console.log(password);
} else {
  console.log("bootstrap: auth user already existed; use a password reset from the Supabase dashboard if needed");
}
