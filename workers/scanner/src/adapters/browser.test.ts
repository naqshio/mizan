import { describe, expect, it } from "vitest";
import { classifyBlock } from "./browser";

describe("classifyBlock", () => {
  it("detects rate limiting", () => {
    expect(classifyBlock({ url: "https://x.com/search", status: 429, bodyText: "" })).toBe("rate limited (429)");
  });
  it("detects login walls", () => {
    expect(classifyBlock({ url: "https://www.instagram.com/accounts/login/?next=/p/x", status: 200, bodyText: "" })).toBe("login wall or challenge page");
    expect(classifyBlock({ url: "https://x.com/i/flow/login", status: 200, bodyText: "" })).toBe("login wall or challenge page");
  });
  it("detects captcha pages", () => {
    expect(classifyBlock({ url: "https://www.tiktok.com/search", status: 200, bodyText: "Please verify you are human" })).toBe("captcha or automated-traffic warning");
  });
  it("passes normal pages", () => {
    expect(classifyBlock({ url: "https://www.tiktok.com/search?q=islam", status: 200, bodyText: "Results for islam" })).toBeNull();
  });
});
