import { describe, expect, it } from "vitest";
import { parseTikTokUrl } from "./tiktok";

describe("parseTikTokUrl", () => {
  it("extracts the handle and video id", () => {
    expect(parseTikTokUrl("https://www.tiktok.com/@user.name/video/7300000000000000000?lang=en")).toEqual({ handle: "user.name", id: "7300000000000000000" });
  });
  it("rejects other links", () => {
    expect(parseTikTokUrl("/tag/islam")).toBeNull();
  });
});
