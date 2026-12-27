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

/** Only allow same-origin relative paths as post-login destinations (open-redirect guard). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/scholar/dashboard";
  return next;
}
