import { describe, expect, it } from "vitest";
import { authorHash, isOwnItem } from "./processor";
import type { RawItem } from "./adapters/types";

const item = (authorHandle: string | null): RawItem => ({
  platform: "reddit",
  kind: "comment",
  externalId: "t1_x",
  url: "https://reddit.com/x",
  authorId: "u1",
  authorHandle,
  text: "text",
  lang: null,
  regionCode: null,
  createdAt: null,
  replyTarget: "t1_x",
});

describe("processor helpers", () => {
  it("recognizes our own posts", () => {
    expect(isOwnItem(item("@MizanVerified"), ["mizanverified"])).toBe(true);
    expect(isOwnItem(item("someone"), ["mizanverified"])).toBe(false);
    expect(isOwnItem(item(null), ["mizanverified"])).toBe(false);
  });
  it("hashes authors per platform with a salt", async () => {
    const a = await authorHash("salt-0123456789ab", "reddit", "u1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(await authorHash("salt-0123456789ab", "youtube", "u1"));
  });
});
