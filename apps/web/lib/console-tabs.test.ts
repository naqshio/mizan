import { describe, expect, it } from "vitest";
import { isActiveTab } from "./console-tabs";

const items = [
  { href: "/admin", label: "Scholars" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/scholar/dashboard", label: "Dashboard" },
];

describe("isActiveTab", () => {
  it("marks the exact tab", () => {
    expect(isActiveTab("/admin", "/admin", items)).toBe(true);
  });
  it("prefers the most specific tab for nested paths", () => {
    expect(isActiveTab("/admin/reports", "/admin", items)).toBe(false);
    expect(isActiveTab("/admin/reports", "/admin/reports", items)).toBe(true);
    expect(isActiveTab("/admin/scholars/123", "/admin", items)).toBe(true);
  });
  it("does not match prefixes that are not path segments", () => {
    expect(isActiveTab("/administrator", "/admin", items)).toBe(false);
  });
});
