import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/problem";
import { liteLayout, liteResponse, escapeHtml } from "@/lib/lite/html";
import { verifyForm, verifyResult } from "@/lib/lite/views";
import { ipRateLimit } from "@/lib/rate-limit";
import { resolveSocialText } from "@/lib/verify/resolve-url";
import { verifyText } from "@/lib/verify/service";

export const dynamic = "force-dynamic";

const limiter = ipRateLimit({ bucket: "verify", limit: 30, windowSeconds: 60 });
const LB_COOKIE = "mizan-lb";

export async function GET(req: NextRequest): Promise<Response> {
  if (req.nextUrl.searchParams.get("full") === "1") {
    const res = NextResponse.redirect(new URL("/", req.url));
    res.cookies.set(LB_COOKIE, "0", { path: "/", maxAge: 31_536_000, sameSite: "lax" });
    return res;
  }
  const html = liteLayout({
    title: "Text-only",
    body: `${verifyForm()}<p class="muted">This page has no images, scripts or web fonts. It works on slow connections and old phones.</p><p><a href="/misconceptions">Common misconceptions</a></p>`,
  });
  return liteResponse(html, { headers: { "set-cookie": `${LB_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax` } });
}

export async function POST(req: NextRequest): Promise<Response> {
  const form = await req.formData().catch(() => null);
  const raw = form?.get("q");
  const q = typeof raw === "string" ? raw.trim().slice(0, 4000) : "";
  if (q.length < 8) {
    return liteResponse(liteLayout({ title: "Verify", body: `<p class="warn">Paste at least one full sentence.</p>${verifyForm(q)}` }), { status: 400 });
  }
  const limit = await limiter(req);
  if (!limit.ok) return liteResponse(liteLayout({ title: "Slow down", body: `<p class="warn">Too many requests. Try again in a minute.</p>${verifyForm(q)}` }), { status: 429 });

  try {
    const isUrl = /^https?:\/\/\S+$/i.test(q);
    const input = isUrl ? await resolveSocialText(q) : { text: q, canonical: null };
    const result = await verifyText(req, { text: input.text, sourceUrl: input.canonical, lang: "en" });
    return liteResponse(liteLayout({ title: "Result", body: `${verifyResult(result)}${verifyForm()}` }));
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Verification failed. Try again.";
    return liteResponse(liteLayout({ title: "Error", body: `<p class="warn">${escapeHtml(message)}</p>${verifyForm(q)}` }), {
      status: error instanceof ApiError ? 400 : 500,
    });
  }
}
