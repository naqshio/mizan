import type { ZodTypeAny } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { ClaimListResponse, PublicClaim, VerifyRequest, VerifyResponse } from "@mizan/shared";

function schema(s: ZodTypeAny): Record<string, unknown> {
  const out = { ...(zodToJsonSchema(s, { target: "jsonSchema7", $refStrategy: "none" }) as Record<string, unknown>) };
  delete out.$schema;
  return out;
}

const problem = {
  description: "RFC 9457 problem details",
  content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
};

/** OpenAPI 3.1 document generated from the same Zod schemas the handlers validate with. */
export function buildOpenApi(siteUrl: string): Record<string, unknown> {
  return {
    openapi: "3.1.0",
    info: {
      title: "MIZAN Public Verification API",
      version: "1.0.0",
      description:
        "Look up scholar-verified claims with primary-source citations. MIZAN never returns AI-generated verdicts; unknown claims are queued for scholar review.",
      contact: { name: "NAQSHIO", url: `${siteUrl}/engineering` },
    },
    servers: [{ url: siteUrl }],
    components: {
      securitySchemes: { apiKey: { type: "apiKey", in: "header", name: "x-api-key" } },
      schemas: {
        VerifyRequest: schema(VerifyRequest),
        VerifyResponse: schema(VerifyResponse),
        PublicClaim: schema(PublicClaim),
        ClaimListResponse: schema(ClaimListResponse),
        Problem: {
          type: "object",
          required: ["type", "title", "status"],
          properties: {
            type: { type: "string" },
            title: { type: "string" },
            status: { type: "integer" },
            detail: { type: "string" },
          },
        },
      },
    },
    paths: {
      "/api/v1/verify": {
        post: {
          summary: "Verify a claim, quote or public post URL",
          security: [{}, { apiKey: [] }],
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/VerifyRequest" } } } },
          responses: {
            "200": { description: "Verification result", content: { "application/json": { schema: { $ref: "#/components/schemas/VerifyResponse" } } } },
            "400": problem,
            "401": problem,
            "429": problem,
            "503": problem,
          },
        },
      },
      "/api/v1/claims": {
        get: {
          summary: "List or search published claims",
          parameters: [
            { name: "q", in: "query", schema: { type: "string", maxLength: 120 } },
            { name: "cursor", in: "query", schema: { type: "string" } },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
            { name: "lang", in: "query", schema: { type: "string", enum: ["en", "ur", "ar", "fr", "id", "tr"] } },
            { name: "misconceptions", in: "query", schema: { type: "string", enum: ["true", "false"] } },
            { name: "category", in: "query", schema: { type: "string" } },
          ],
          responses: {
            "200": { description: "Page of claims", content: { "application/json": { schema: { $ref: "#/components/schemas/ClaimListResponse" } } } },
            "400": problem,
          },
        },
      },
      "/api/v1/claims/{slug}": {
        get: {
          summary: "A published claim with citations and perspectives",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Claim", content: { "application/json": { schema: { $ref: "#/components/schemas/PublicClaim" } } } },
            "404": problem,
          },
        },
      },
      "/api/og/card/{slug}": {
        get: {
          summary: "Evidence card image",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "format", in: "query", schema: { type: "string", enum: ["landscape", "portrait", "svg"] } },
          ],
          responses: {
            "200": { description: "PNG or SVG image", content: { "image/png": {}, "image/svg+xml": {} } },
            "404": problem,
          },
        },
      },
    },
  };
}
