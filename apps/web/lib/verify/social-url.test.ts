import { describe, expect, it } from "vitest";
import { decodeEntities, parseSocialUrl, textFromEmbedHtml } from "./social-url";

describe("parseSocialUrl", () => {
  it("canonicalizes supported platforms", () => {
    expect(parseSocialUrl("https://youtu.be/dQw4w9WgXcQ")?.canonical).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(parseSocialUrl("https://www.youtube.com/shorts/abcDEF12345")?.platform).toBe("youtube");
    expect(parseSocialUrl("https://twitter.com/someone/status/1234567890")?.canonical).toBe("https://x.com/someone/status/1234567890");
    expect(parseSocialUrl("https://bsky.app/profile/alice.bsky.social/post/3kabc123xyz")?.bluesky).toEqual({
      handle: "alice.bsky.social",
      rkey: "3kabc123xyz",
    });
    expect(parseSocialUrl("https://www.reddit.com/r/islam/comments/abc123/some_title/")?.canonical).toBe(
      "https://www.reddit.com/r/islam/comments/abc123/_/",
    );
    expect(parseSocialUrl("https://www.tiktok.com/@user.name/video/7300000000000000000")?.platform).toBe("tiktok");
  });

  it("rejects hosts outside the allowlist (SSRF guard)", () => {
    expect(parseSocialUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(parseSocialUrl("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseSocialUrl("https://user:pass@x.com/a/status/123456")).toBeNull();
    expect(parseSocialUrl("https://x.com:8443/a/status/123456")).toBeNull();
    expect(parseSocialUrl("javascript:alert(1)")).toBeNull();
    expect(parseSocialUrl("not a url")).toBeNull();
  });

  it("rejects unsupported paths on allowed hosts", () => {
    expect(parseSocialUrl("https://x.com/settings")).toBeNull();
    expect(parseSocialUrl("https://www.youtube.com/feed/trending")).toBeNull();
  });
});

describe("embed helpers", () => {
  it("extracts post text from oEmbed HTML", () => {
    const html = '<blockquote><p lang="en" dir="ltr">Islam &amp; peace<br>line two <a href="#">#tag</a></p>&mdash; Name</blockquote>';
    expect(textFromEmbedHtml(html)).toBe("Islam & peace line two #tag");
  });
  it("decodes numeric entities", () => {
    expect(decodeEntities("&#39;a&#x27;")).toBe("'a'");
  });
});
