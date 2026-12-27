import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "./env";
import { readServerEnv } from "./env.server";

describe("parsePublicEnv", () => {
  it("returns null when values are missing (build without secrets)", () => {
    expect(parsePublicEnv({ supabaseUrl: undefined, supabaseAnonKey: undefined })).toBeNull();
  });
  it("returns null for malformed values", () => {
    expect(parsePublicEnv({ supabaseUrl: "not a url", supabaseAnonKey: "x".repeat(30) })).toBeNull();
  });
  it("parses valid values", () => {
    const env = parsePublicEnv({ supabaseUrl: "https://abc.supabase.co", supabaseAnonKey: "x".repeat(30) });
    expect(env?.supabaseUrl).toBe("https://abc.supabase.co");
  });
});

describe("readServerEnv", () => {
  it("returns null for missing secrets", () => {
    expect(readServerEnv("CARD_SECRET", {})).toBeNull();
  });
  it("rejects weak card secrets", () => {
    expect(readServerEnv("CARD_SECRET", { CARD_SECRET: "short" })).toBeNull();
  });
  it("coerces numeric budgets", () => {
    expect(readServerEnv("AI_DAILY_TOKEN_BUDGET", { AI_DAILY_TOKEN_BUDGET: "50000" })).toBe(50000);
  });
});
