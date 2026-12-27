import { describe, expect, it } from "vitest";
import { buildOpenApi } from "./openapi";

describe("buildOpenApi", () => {
  const doc = buildOpenApi("https://mizan.example") as {
    openapi: string;
    paths: Record<string, unknown>;
    components: { schemas: Record<string, { type?: string; properties?: Record<string, unknown> }> };
  };

  it("declares OpenAPI 3.1 with the public paths", () => {
    expect(doc.openapi).toBe("3.1.0");
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(["/api/v1/verify", "/api/v1/claims", "/api/v1/claims/{slug}"]));
  });

  it("derives request/response schemas from Zod", () => {
    expect(doc.components.schemas.VerifyResponse?.properties).toHaveProperty("status");
    expect(doc.components.schemas.VerifyRequest?.properties).toHaveProperty("text");
  });
});
