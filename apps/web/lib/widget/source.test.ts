import { describe, expect, it } from "vitest";
import { WIDGET_JS } from "./source";

describe("widget source", () => {
  it("is syntactically valid JavaScript", () => {
    expect(() => new Function(WIDGET_JS)).not.toThrow();
  });
  it("never assigns innerHTML", () => {
    expect(WIDGET_JS).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  });
  it("renders in a closed shadow root", () => {
    expect(WIDGET_JS).toContain('attachShadow({ mode: "closed" })');
  });
});
