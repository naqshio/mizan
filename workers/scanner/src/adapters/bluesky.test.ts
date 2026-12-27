import { describe, expect, it } from "vitest";
import { linkFacets, postUrl } from "./bluesky";

describe("bluesky helpers", () => {
  it("computes UTF-8 byte offsets for link facets", () => {
    const text = "مصدر: https://mizan.example/claims/x end";
    const [facet] = linkFacets(text);
    const bytes = new TextEncoder().encode(text);
    const decoded = new TextDecoder().decode(bytes.slice(facet?.index.byteStart, facet?.index.byteEnd));
    expect(decoded).toBe("https://mizan.example/claims/x");
  });
  it("builds public post URLs", () => {
    expect(postUrl("at://did:plc:abc/app.bsky.feed.post/3kxyz", "mizan.bsky.social")).toBe("https://bsky.app/profile/mizan.bsky.social/post/3kxyz");
  });
});
