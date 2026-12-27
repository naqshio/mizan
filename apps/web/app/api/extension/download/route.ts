import { EXTENSION_FILES, EXTENSION_VERSION } from "@/lib/extension/bundle.generated";
import { getSiteUrl } from "@/lib/env";
import { createZip } from "@/lib/zip";

export const runtime = "nodejs";
export const dynamic = "force-static";

/**
 * One-click download of the Chrome/Edge extension as an unpacked-extension zip. Built in memory
 * from the extension source of this deployment; defaults.json pre-fills this site's address in
 * the extension settings (host permission is still requested from the user).
 */
export function GET(): Response {
  const entries = Object.entries(EXTENSION_FILES).map(([name, data]) => ({ name, data }));
  entries.push({ name: "defaults.json", data: JSON.stringify({ origin: getSiteUrl() }) });
  const zip = createZip(entries);
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="mizan-chrome-extension.zip"',
      "content-length": String(zip.length),
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "x-extension-version": EXTENSION_VERSION,
      "x-content-type-options": "nosniff",
    },
  });
}
