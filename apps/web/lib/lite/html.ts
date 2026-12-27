/**
 * F18 Low-Bandwidth Text-First Mode. Lite pages are plain HTML from Route Handlers: no React
 * runtime, no web fonts, no images, no 3D. Budget: 50 KB per page.
 */
export const LITE_BUDGET_BYTES = 50 * 1024;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const CSS =
  "body{margin:0;background:#0B1010;color:#F3EEE2;font:16px/1.6 system-ui,-apple-system,'Segoe UI',sans-serif}" +
  "main{max-width:42rem;margin:0 auto;padding:1rem}a{color:#D6B46E}h1,h2{line-height:1.25}" +
  "textarea{width:100%;box-sizing:border-box;background:#141B1B;color:#F3EEE2;border:1px solid #24302F;padding:.6rem;font:inherit}" +
  "button{background:#D6B46E;color:#0B1010;border:0;padding:.7rem 1.4rem;font:inherit;font-weight:700;min-height:44px}" +
  ".box{border:1px solid #24302F;padding:.8rem;margin:1rem 0}.muted{color:#A3ADA8}.ok{color:#3CC79A}.warn{color:#F06A6A}" +
  ":focus-visible{outline:2px solid #D6B46E;outline-offset:2px}";

export function liteLayout({ title, body, lang = "en", dir = "ltr" }: { title: string; body: string; lang?: string; dir?: "ltr" | "rtl" }): string {
  return `<!doctype html><html lang="${escapeHtml(lang)}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)} · MIZAN</title><style>${CSS}</style></head><body><main><p><a href="/lite"><strong>MIZAN</strong></a> · <span class="muted">text-only</span> · <a href="/lite?full=1">Full version</a></p>${body}<hr><p class="muted"><a href="/engineering">Engineered by NAQSHIO</a> · Engineering a lasting impact</p></main></body></html>`;
}

export function liteResponse(html: string, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return new Response(html, {
    status: init.status ?? 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...init.headers,
    },
  });
}
