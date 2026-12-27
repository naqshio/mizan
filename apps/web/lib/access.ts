/** Pure access policy for protected areas, shared by middleware and tests (R6.1, R7.1). */
export type Role = "super_admin" | "scholar";

export interface AccessProfile {
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
}

export type AccessDecision = { action: "allow" } | { action: "redirect"; to: string };

const PASSWORD_PATH = "/account/password";

export function requiredRoleFor(path: string): Role | "authenticated" | null {
  if (path === "/admin" || path.startsWith("/admin/")) return "super_admin";
  if (path === "/scholar" || path.startsWith("/scholar/")) return "scholar";
  if (path === "/account" || path.startsWith("/account/")) return "authenticated";
  return null;
}

/**
 * Edge check used by middleware: protected paths need a valid session, nothing more. Role,
 * active status and the forced password change are enforced by the console layouts
 * (requireRole) and by RLS, which already load the profile, so middleware never queries it.
 */
export function decideSessionAccess(path: string, signedIn: boolean): AccessDecision {
  if (requiredRoleFor(path) === null || signedIn) return { action: "allow" };
  return { action: "redirect", to: `/login?next=${encodeURIComponent(path)}` };
}

export function decideAccess(path: string, signedIn: boolean, profile: AccessProfile | null): AccessDecision {
  const required = requiredRoleFor(path);
  if (required === null) return { action: "allow" };
  if (!signedIn) return { action: "redirect", to: `/login?next=${encodeURIComponent(path)}` };
  if (!profile || !profile.isActive) return { action: "redirect", to: "/login?e=inactive" };
  if (profile.mustChangePassword && path !== PASSWORD_PATH) return { action: "redirect", to: PASSWORD_PATH };
  if (required === "authenticated") return { action: "allow" };
  if (required === "super_admin" && profile.role !== "super_admin") return { action: "redirect", to: "/" };
  return { action: "allow" };
}

/** Default landing page per role: the Super Admin Console for super admins, the dashboard for scholars. */
export function homeFor(role: Role | null | undefined): string {
  return role === "super_admin" ? "/admin" : "/scholar/dashboard";
}

function isSafePath(next: string | null | undefined): next is string {
  return Boolean(next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\"));
}

/** Only allow same-origin relative paths as post-login destinations (open-redirect guard). */
export function safeNextPath(next: string | null | undefined, role?: Role | null): string {
  return isSafePath(next) ? next : homeFor(role);
}
