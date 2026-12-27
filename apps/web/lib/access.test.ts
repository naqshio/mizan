import { describe, expect, it } from "vitest";
import { decideAccess, decideSessionAccess, homeFor, safeNextPath, type AccessProfile } from "./access";

const scholar: AccessProfile = { role: "scholar", isActive: true, mustChangePassword: false };
const admin: AccessProfile = { role: "super_admin", isActive: true, mustChangePassword: false };

describe("decideAccess", () => {
  it("allows public paths without a session", () => {
    expect(decideAccess("/", false, null)).toEqual({ action: "allow" });
    expect(decideAccess("/engineering", false, null)).toEqual({ action: "allow" });
  });
  it("sends anonymous users to login with a return path", () => {
    expect(decideAccess("/scholar/dashboard", false, null)).toEqual({
      action: "redirect",
      to: "/login?next=%2Fscholar%2Fdashboard",
    });
  });
  it("blocks scholars from the admin console", () => {
    expect(decideAccess("/admin", true, scholar)).toEqual({ action: "redirect", to: "/" });
  });
  it("lets the super admin into both areas", () => {
    expect(decideAccess("/admin/scholars", true, admin)).toEqual({ action: "allow" });
    expect(decideAccess("/scholar/dashboard", true, admin)).toEqual({ action: "allow" });
  });
  it("rejects inactive accounts", () => {
    expect(decideAccess("/scholar/dashboard", true, { ...scholar, isActive: false })).toEqual({
      action: "redirect",
      to: "/login?e=inactive",
    });
  });
  it("forces a password change first", () => {
    const fresh = { ...scholar, mustChangePassword: true };
    expect(decideAccess("/scholar/dashboard", true, fresh)).toEqual({ action: "redirect", to: "/account/password" });
    expect(decideAccess("/account/password", true, fresh)).toEqual({ action: "allow" });
  });
  it("does not treat lookalike paths as protected", () => {
    expect(decideAccess("/administrator", false, null)).toEqual({ action: "allow" });
  });
});

describe("safeNextPath", () => {
  it("rejects protocol-relative and absolute URLs", () => {
    expect(safeNextPath("//evil.example")).toBe("/scholar/dashboard");
    expect(safeNextPath("https://evil.example")).toBe("/scholar/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/scholar/dashboard");
  });
  it("keeps same-origin paths", () => {
    expect(safeNextPath("/admin")).toBe("/admin");
  });
});

describe("post-login destination", () => {
  it("sends super admins to the admin console by default", () => {
    expect(homeFor("super_admin")).toBe("/admin");
    expect(safeNextPath(undefined, "super_admin")).toBe("/admin");
    expect(safeNextPath("", "super_admin")).toBe("/admin");
  });
  it("sends scholars to the dashboard by default", () => {
    expect(safeNextPath(undefined, "scholar")).toBe("/scholar/dashboard");
  });
  it("honors an explicit safe return path for either role", () => {
    expect(safeNextPath("/scholar/alerts", "super_admin")).toBe("/scholar/alerts");
    expect(safeNextPath("//evil.example", "super_admin")).toBe("/admin");
  });
});

describe("decideSessionAccess", () => {
  it("never needs a session on public paths", () => {
    expect(decideSessionAccess("/", false)).toEqual({ action: "allow" });
  });
  it("redirects signed-out visitors away from protected paths", () => {
    expect(decideSessionAccess("/admin/reports", false)).toEqual({ action: "redirect", to: "/login?next=%2Fadmin%2Freports" });
  });
  it("lets any session through; layouts check the role", () => {
    expect(decideSessionAccess("/admin", true)).toEqual({ action: "allow" });
  });
});
