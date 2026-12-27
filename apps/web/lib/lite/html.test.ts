import { describe, expect, it } from "vitest";
import { LITE_BUDGET_BYTES, escapeHtml, liteLayout } from "./html";

describe("lite html", () => {
  it("escapes markup", () => {
    expect(escapeHtml(`<script>alert("x")</script>&'`)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;");
  });

  it("has no scripts, images or web fonts and stays within budget", () => {
    const html = liteLayout({ title: "Test", body: "<p>" + "x".repeat(2000) + "</p>" });
    expect(html).not.toMatch(/<script|<img|@font-face|<link/i);
    expect(new TextEncoder().encode(html).byteLength).toBeLessThan(LITE_BUDGET_BYTES);
  });
});
