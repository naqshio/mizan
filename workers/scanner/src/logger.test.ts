import { describe, expect, it } from "vitest";
import { createLogger, redact } from "./logger";

describe("logger", () => {
  it("redacts secret-looking fields", () => {
    expect(redact({ apiKey: "abc", token: "t", query: "islam" })).toEqual({ apiKey: "[redacted]", token: "[redacted]", query: "islam" });
  });
  it("writes JSON lines with inherited fields", () => {
    const lines: string[] = [];
    createLogger({ runId: "r1" }, (l) => lines.push(l)).child({ platform: "reddit" }).info("hello", { n: 1 });
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({ level: "info", msg: "hello", runId: "r1", platform: "reddit", n: 1 });
  });
});
