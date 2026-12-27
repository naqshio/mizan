import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { decideAccess, requiredRoleFor, type AccessProfile } from "@/lib/access";
import { getPublicEnv } from "@/lib/env";

const ProfileRow = z.object({
  role: z.enum(["super_admin", "scholar"]),
  is_active: z.boolean(),
  must_change_password: z.boolean(),
});

function redirectKeepingCookies(from: NextResponse, request: NextRequest, to: string): NextResponse {
  const redirect = NextResponse.redirect(new URL(to, request.url));
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const path = request.nextUrl.pathname;

  // F18: Save-Data visitors (or those who chose text-only) get the lite page unless they opted out.
  const lb = request.cookies.get("mizan-lb")?.value;
  if (path === "/" && (lb === "1" || (lb !== "0" && request.headers.get("save-data") === "on"))) {
    return NextResponse.redirect(new URL("/lite", request.url));
  }

  const isProtected = requiredRoleFor(path) !== null;
  const env = getPublicEnv();

  if (!env) {
    return isProtected ? NextResponse.redirect(new URL("/login?e=not-configured", request.url)) : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // Refreshes the session cookie on every request; getUser() validates the JWT with Supabase Auth.
  const { data } = await supabase.auth.getUser();
  if (!isProtected) return response;

  let profile: AccessProfile | null = null;
  if (data.user) {
    const { data: row } = await supabase
      .from("profiles")
      .select("role, is_active, must_change_password")
      .eq("id", data.user.id)
      .maybeSingle();
    const parsed = ProfileRow.safeParse(row);
    if (parsed.success) {
      profile = {
        role: parsed.data.role,
        isActive: parsed.data.is_active,
        mustChangePassword: parsed.data.must_change_password,
      };
    }
  }

  const decision = decideAccess(path, Boolean(data.user), profile);
  return decision.action === "allow" ? response : redirectKeepingCookies(response, request, decision.to);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/og|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)"],
};
