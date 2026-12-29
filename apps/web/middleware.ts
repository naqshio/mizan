import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideSessionAccess, requiredRoleFor } from "@/lib/access";
import { LOCALE_COOKIE, isLanguage } from "@/lib/i18n/locale";
import { getPublicEnv } from "@/lib/env";
import { buildCsp, generateNonce } from "@/lib/security/csp";
import { verifySessionUserId } from "@/lib/supabase/session";

function withSecurity(res: NextResponse, csp: string): NextResponse {
  res.headers.set("content-security-policy", csp);
  return res;
}

function redirectKeepingCookies(from: NextResponse | null, request: NextRequest, to: string, csp: string): NextResponse {
  const redirect = NextResponse.redirect(new URL(to, request.url));
  for (const cookie of from?.cookies.getAll() ?? []) redirect.cookies.set(cookie);
  return withSecurity(redirect, csp);
}

/**
 * Per-request work is kept to the minimum so navigation stays fast:
 * - public pages: CSP nonce only, no Supabase call at all
 * - protected pages: local session verification (no getUser() round trip; Supabase Auth is only
 *   contacted to refresh an expired access token). No profile query: role, active status and the
 *   forced password change are enforced by the console layouts and by RLS.
 */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  const path = request.nextUrl.pathname;
  const env = getPublicEnv();
  const nonce = generateNonce();
  const csp = buildCsp(nonce, { supabaseUrl: env?.supabaseUrl ?? null, dev: process.env.NODE_ENV === "development" });

  // Next.js reads the nonce from the request's CSP header and applies it to its inline scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);
  // `?lang=xx` pins the page language (hreflang URLs) and remembers it for later visits.
  const langParam = request.nextUrl.searchParams.get("lang");
  const pinnedLang = isLanguage(langParam) ? langParam : null;
  if (pinnedLang) requestHeaders.set("x-mizan-lang", pinnedLang);
  else requestHeaders.delete("x-mizan-lang");
  const next = () => {
    const res = withSecurity(NextResponse.next({ request: { headers: requestHeaders } }), csp);
    if (pinnedLang) res.cookies.set(LOCALE_COOKIE, pinnedLang, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
    return res;
  };

  // F18: Save-Data visitors (or those who chose text-only) get the lite page unless they opted out.
  const lb = request.cookies.get("mizan-lb")?.value;
  if (path === "/" && (lb === "1" || (lb !== "0" && request.headers.get("save-data") === "on"))) {
    return redirectKeepingCookies(null, request, "/lite", csp);
  }

  const isProtected = requiredRoleFor(path) !== null;
  if (!isProtected) return next();
  if (!env) return redirectKeepingCookies(null, request, "/login?e=not-configured", csp);

  // Fast path: no Supabase auth cookie means no session, so skip the client entirely.
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    return redirectKeepingCookies(null, request, `/login?next=${encodeURIComponent(path)}`, csp);
  }

  let response = next();
  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list: Array<{ name: string; value: string; options?: CookieOptions }>) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = next();
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  const userId = await verifySessionUserId(supabase);
  const decision = decideSessionAccess(path, Boolean(userId));
  return decision.action === "allow" ? response : redirectKeepingCookies(response, request, decision.to, csp);
}

export const config = {
  matcher: [
    {
      source: "/((?!api/|_next/static|_next/image|favicon.ico|widget.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
