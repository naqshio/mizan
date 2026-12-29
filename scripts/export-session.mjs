#!/usr/bin/env node
// Exports a logged-in Playwright session for the scanner's browser adapters (R5.13).
//
//   pnpm export:session x            # or instagram, tiktok
//   pnpm export:session x --out x-session.json
//
// Opens a visible Chromium window on the platform's login page. Log in as @MizanVerified (complete
// any two-factor prompt), then press Enter in this terminal. The script checks that a session
// cookie exists and prints the minified storageState JSON for the matching GitHub secret:
//   X_STORAGE_STATE, INSTAGRAM_STORAGE_STATE or TIKTOK_STORAGE_STATE.
//
// The output is a live login credential. Never commit it, paste it in chats or log it in CI.
// With --out the file is written with 0600 permissions; delete it after setting the secret.
// Requires Playwright from workers/scanner: `pnpm install` and
// `pnpm --filter @mizan/scanner exec playwright install chromium` once.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createInterface } from "node:readline/promises";
import { stdin, stderr, stdout, argv, exit } from "node:process";

const PLATFORMS = {
  x: { login: "https://x.com/i/flow/login", domains: ["x.com", "twitter.com"], cookie: "auth_token", secret: "X_STORAGE_STATE" },
  instagram: { login: "https://www.instagram.com/accounts/login/", domains: ["instagram.com"], cookie: "sessionid", secret: "INSTAGRAM_STORAGE_STATE" },
  tiktok: { login: "https://www.tiktok.com/login", domains: ["tiktok.com"], cookie: "sessionid", secret: "TIKTOK_STORAGE_STATE" },
};
// GitHub Actions secrets are limited to 48 KB.
const SECRET_LIMIT = 48 * 1024;

const log = (msg) => stderr.write(`${msg}\n`);
const fail = (msg) => {
  log(`export-session: ${msg}`);
  exit(1);
};

const args = argv.slice(2);
const platform = args.find((a) => !a.startsWith("--"));
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0 ? args[outIndex + 1] : undefined;
const config = platform ? PLATFORMS[platform] : undefined;
if (!config) fail(`usage: pnpm export:session <${Object.keys(PLATFORMS).join("|")}> [--out file.json]`);
if (outIndex >= 0 && !outPath) fail("--out needs a file path");

let chromium;
try {
  const require = createRequire(new URL("../workers/scanner/package.json", import.meta.url));
  ({ chromium } = require("playwright"));
} catch {
  fail("Playwright is not installed. Run `pnpm install`, then `pnpm --filter @mizan/scanner exec playwright install chromium`.");
}

const onDomain = (host) => config.domains.some((d) => host === d || host.endsWith(`.${d}`));

const browser = await chromium.launch({ headless: false });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
  const page = await context.newPage();
  await page.goto(config.login, { waitUntil: "domcontentloaded" });

  log(`\nA browser window is open on ${config.login}`);
  log("1. Log in as @MizanVerified (finish any verification or two-factor step).");
  log("2. Wait until you see the home feed.");
  const rl = createInterface({ input: stdin, output: stderr });
  await rl.question("3. Press Enter here to export the session… ");
  rl.close();

  const state = await context.storageState();
  // Keep only this platform's cookies and storage, so the secret holds nothing else.
  const filtered = {
    cookies: state.cookies.filter((c) => onDomain(c.domain.replace(/^\./, ""))),
    origins: state.origins.filter((o) => onDomain(new URL(o.origin).hostname)),
  };
  if (!filtered.cookies.some((c) => c.name === config.cookie && c.value)) {
    fail(`no "${config.cookie}" cookie found: the login did not complete. Nothing was exported.`);
  }

  const json = JSON.stringify(filtered);
  const bytes = Buffer.byteLength(json);
  if (bytes > SECRET_LIMIT) {
    // Local storage is optional for the scanner; cookies carry the session.
    filtered.origins = [];
  }
  const finalJson = JSON.stringify(filtered);
  if (Buffer.byteLength(finalJson) > SECRET_LIMIT) fail("the session is larger than GitHub's 48 KB secret limit even without local storage.");

  if (outPath) {
    writeFileSync(outPath, finalJson, { mode: 0o600 });
    log(`\nSaved ${Buffer.byteLength(finalJson)} bytes to ${outPath}.`);
    log(`Set it with: gh secret set ${config.secret} < ${outPath}   (then delete the file)`);
  } else {
    log(`\nCopy the line below into the GitHub secret ${config.secret}. It is a login credential; do not share it.\n`);
    stdout.write(`${finalJson}\n`);
  }
  log("Sessions expire. Re-run this when the scanner reports a login wall for this platform.");
} finally {
  await browser.close();
}
