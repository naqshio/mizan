import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { decideAccess, requiredRoleFor, type AccessProfile } from "@/lib/access";
import { getPublicEnv } from "@/lib/env";
import { buildCsp, generateNonce } from "@/lib/security/csp";

const ProfileRow = z.object({
  role: z.enum(["super_admin", "scholar"]),
  is_active: z.boolean(),
  must_change_password: z.boolean(),
});

function withSecurity(res: NextResponse, csp: string): NextResponse {
  res.headers.set("content-security-policy", csp);
  return res;
}

function redirectKeepingCookies(from: NextResponse | null, request: NextRequest, to: string, csp: string): NextResponse {
  const redirect = NextResponse.redirect(new URL(to, request.url));
  for (const cookie of from?.cookies.getAll() ?? []) redirect.cookies.set(cookie);
  return withSecurity(redirect, csp);
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const path = request.nextUrl.pathname;
  const env = getPublicEnv();
  const nonce = generateNonce();
  const csp = buildCsp(nonce, { supabaseUrl: env?.supabaseUrl ?? null, dev: process.env.NODE_ENV === "development" });

  // Next.js reads the nonce from the request's CSP header and applies it to its inline scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);
  const next = () => withSecurity(NextResponse.next({ request: { headers: requestHeaders } }), csp);

  // F18: Save-Data visitors (or those who chose text-only) get the lite page unless they opted out.
  const lb = request.cookies.get("mizan-lb")?.value;
  if (path === "/" && (lb === "1" || (lb !== "0" && request.headers.get("save-data") === "on"))) {
    return redirectKeepingCookies(null, request, "/lite", csp);
  }

  const isProtected = requiredRoleFor(path) !== null;
  if (!env) return isProtected ? redirectKeepingCookies(null, request, "/login?e=not-configured", csp) : next();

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

  // Refreshes the session cookie on every request; getUser() validates the JWT with Supabase Auth.
  const { data } = await supabase.auth.getUser();
  if (!isProtected) return response;

  let profile: AccessProfile | null = null;
  if (data.user) {
    const { data: row } = await supabase.from("profiles").select("role, is_active, must_change_password").eq("id", data.user.id).maybeSingle();
    const parsed = ProfileRow.safeParse(row);
    if (parsed.success) {
      profile = { role: parsed.data.role, isActive: parsed.data.is_active, mustChangePassword: parsed.data.must_change_password };
    }
  }

  const decision = decideAccess(path, Boolean(data.user), profile);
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
