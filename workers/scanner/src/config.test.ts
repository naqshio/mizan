import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

const base = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
  AUTHOR_HASH_SALT: "s".repeat(20),
  MIZAN_SITE_URL: "https://mizan.example/",
};

describe("loadConfig", () => {
  it("reports missing core settings instead of throwing", () => {
    const r = loadConfig({});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing).toEqual(expect.arrayContaining(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]));
  });
  it("parses flags, trims the site URL and normalizes self handles", () => {
    const r = loadConfig({ ...base, DRY_RUN: "true", SELF_HANDLES: "@MizanVerified, mizan_bot" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.DRY_RUN).toBe(true);
      expect(r.config.MIZAN_SITE_URL).toBe("https://mizan.example");
      expect(r.config.SELF_HANDLES).toEqual(["mizanverified", "mizan_bot"]);
      expect(r.config.YOUTUBE_API_KEY).toBeUndefined();
    }
  });

  it("keeps shadow mode on unless it is explicitly switched off", () => {
    const shadow = (v?: string) => {
      const r = loadConfig(v === undefined ? base : { ...base, SCANNER_SHADOW_MODE: v });
      if (!r.ok) throw new Error("config");
      return r.config.SCANNER_SHADOW_MODE;
    };
    expect(shadow()).toBe(true);
    expect(shadow("")).toBe(true);
    expect(shadow("true")).toBe(true);
    expect(shadow("anything-else")).toBe(true);
    expect(shadow("false")).toBe(false);
    expect(shadow("0")).toBe(false);
  });
});
