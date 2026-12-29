import { describe, expect, it } from "vitest";
import { DraftImportBody, toDraftRow } from "./draft-import";

const draft = {
  slug: "example-claim",
  claimText: "An example viral claim",
  claimClass: "muttafiqa",
  verdict: "distorted",
  summary: "What the sources say about it.",
};

describe("draft import", () => {
  it("applies defaults and maps to the RPC row shape", () => {
    const parsed = DraftImportBody.parse({ drafts: [draft] });
    const row = toDraftRow(parsed.drafts[0]!, "f".repeat(64));
    expect(row).toMatchObject({ slug: "example-claim", verdict_summary: { en: "What the sources say about it." }, is_misconception: true, common_ground: null });
  });
  it("rejects duplicate slugs and invalid verdicts", () => {
    expect(DraftImportBody.safeParse({ drafts: [draft, draft] }).success).toBe(false);
    expect(DraftImportBody.safeParse({ drafts: [{ ...draft, verdict: "true" }] }).success).toBe(false);
  });
  it("caps a batch at 50 drafts", () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ ...draft, slug: `claim-${i}` }));
    expect(DraftImportBody.safeParse({ drafts: many }).success).toBe(false);
  });
});
