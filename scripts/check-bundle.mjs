#!/usr/bin/env node
// Initial JavaScript budget for the home route (NFR-5). Run after `next build`.
// Target 170 KB gzip (warn), hard cap 200 KB gzip (fail). The lazy Three.js chunk is excluded
// automatically because dynamically imported chunks are not part of the route's initial set.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const TARGET_KB = 170;
const CAP_KB = 200;
const nextDir = fileURLToPath(new URL("../apps/web/.next", import.meta.url));
const appManifestPath = join(nextDir, "app-build-manifest.json");
if (!existsSync(appManifestPath)) {
  console.error("check-bundle: run `pnpm --filter @mizan/web build` first");
  process.exit(1);
}

const appManifest = JSON.parse(readFileSync(appManifestPath, "utf8"));
const buildManifest = JSON.parse(readFileSync(join(nextDir, "build-manifest.json"), "utf8"));
const routeKey = Object.keys(appManifest.pages).find((k) => k === "/(site)/page" || k === "/page");
if (!routeKey) {
  console.error(`check-bundle: home route not found in manifest (${Object.keys(appManifest.pages).join(", ")})`);
  process.exit(1);
}

const files = new Set([...(buildManifest.rootMainFiles ?? []), ...appManifest.pages[routeKey]].filter((f) => f.endsWith(".js")));
let total = 0;
for (const file of files) total += gzipSync(readFileSync(join(nextDir, file))).length;
const kb = total / 1024;

console.log(`check-bundle: ${routeKey} initial JS ${kb.toFixed(1)} KB gzip across ${files.size} files`);
if (kb > CAP_KB) {
  console.error(`check-bundle: exceeds the ${CAP_KB} KB hard cap`);
  process.exit(1);
}
if (kb > TARGET_KB) console.warn(`check-bundle: above the ${TARGET_KB} KB target; investigate before adding more client code`);
