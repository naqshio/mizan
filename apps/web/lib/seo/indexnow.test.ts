import { afterEach, describe, expect, it, vi } from "vitest";
import { buildIndexNowPayload, indexNowKey, isPublicHost, submitToIndexNow } from "./indexnow";

describe("IndexNow", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("validates the key format", () => {
    expect(indexNowKey({ INDEXNOW_KEY: "abc" })).toBeNull();
    expect(indexNowKey({ INDEXNOW_KEY: "a1b2c3d4e5f6" })).toBe("a1b2c3d4e5f6");
    expect(indexNowKey({ INDEXNOW_KEY: "bad key!" })).toBeNull();
  });

  it("builds absolute, de-duplicated same-host URLs with the key location", () => {
    const p = buildIndexNowPayload("https://mizan.example", "a1b2c3d4", ["/claims/a", "/claims/a", "https://evil.example/x"]);
    expect(p).toEqual({
      host: "mizan.example",
      key: "a1b2c3d4",
      keyLocation: "https://mizan.example/indexnow-key.txt",
      urlList: ["https://mizan.example/claims/a"],
    });
    expect(buildIndexNowPayload("https://mizan.example", "a1b2c3d4", [])).toBeNull();
  });

  it("never announces local or preview hosts", () => {
    expect(isPublicHost("http://localhost:3000")).toBe(false);
    expect(isPublicHost("https://mizan-git-x.vercel.app")).toBe(false);
    expect(isPublicHost("https://mizan.naqshio.com")).toBe(true);
  });

  it("posts to the IndexNow endpoint", async () => {
    vi.stubEnv("INDEXNOW_KEY", "a1b2c3d4e5f6");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://mizan.naqshio.com");
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    expect(await submitToIndexNow(["/claims/a"], fetchImpl)).toEqual({ status: "sent", count: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.indexnow.org/indexnow");
    expect(JSON.parse(String(init.body))).toMatchObject({ host: "mizan.naqshio.com", urlList: ["https://mizan.naqshio.com/claims/a"] });
  });

  it("skips without a key", async () => {
    vi.stubEnv("INDEXNOW_KEY", "");
    expect((await submitToIndexNow(["/claims/a"], vi.fn())).status).toBe("skipped");
  });
});
