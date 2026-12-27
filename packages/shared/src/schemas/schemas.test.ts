import { describe, expect, it } from "vitest";
import { ScholarDashboard } from "./analytics";
import { InquiryInput, ProvisionScholarInput } from "./forms";
import { LocalizedText } from "./primitives";
import { PublishClaimInput } from "./publish";
import { PrimarySourceInput, SourceInput, sanitizeSearch } from "./sources";
import { VerifyRequest } from "./verify";

const SRC_A = "11111111-1111-4111-8111-111111111111";
const SRC_B = "22222222-2222-4222-8222-222222222222";

const baseClaim = {
  alertId: null,
  slug: "test-claim",
  claimText: "A claim long enough",
  claimClass: "muttafiqa" as const,
  verdict: "fabricated" as const,
  verdictSummary: { en: "Summary" },
  citations: [{ sourceId: SRC_A }],
};

describe("VerifyRequest", () => {
  it("accepts text", () => {
    expect(VerifyRequest.parse({ text: "some viral forward" }).lang).toBe("en");
  });
  it("rejects both text and url", () => {
    expect(VerifyRequest.safeParse({ text: "some viral forward", url: "https://example.com" }).success).toBe(false);
  });
  it("rejects neither", () => {
    expect(VerifyRequest.safeParse({}).success).toBe(false);
  });
  it("rejects unknown keys", () => {
    expect(VerifyRequest.safeParse({ text: "some viral forward", admin: true }).success).toBe(false);
  });
});

describe("LocalizedText", () => {
  it("requires English", () => {
    expect(LocalizedText.safeParse({ ur: "متن" }).success).toBe(false);
    expect(LocalizedText.safeParse({ en: "text", ur: "متن" }).success).toBe(true);
  });
  it("rejects unsupported languages", () => {
    expect(LocalizedText.safeParse({ en: "text", de: "Text" }).success).toBe(false);
  });
});

describe("PublishClaimInput", () => {
  it("accepts a minimal muttafiqa claim", () => {
    expect(PublishClaimInput.safeParse(baseClaim).success).toBe(true);
  });
  it("rejects ikhtilafi with one perspective", () => {
    const r = PublishClaimInput.safeParse({
      ...baseClaim,
      claimClass: "ikhtilafi",
      commonGround: { en: "Shared ground" },
      perspectives: [{ school: "shafii", positionText: { en: "p" }, citationIds: [SRC_A] }],
    });
    expect(r.success).toBe(false);
  });
  it("accepts ikhtilafi with two cited perspectives and common ground", () => {
    const r = PublishClaimInput.safeParse({
      ...baseClaim,
      claimClass: "ikhtilafi",
      commonGround: { en: "Shared ground" },
      citations: [{ sourceId: SRC_A }, { sourceId: SRC_B }],
      perspectives: [
        { school: "shafii", positionText: { en: "p1" }, citationIds: [SRC_A] },
        { school: "hanbali", positionText: { en: "p2" }, citationIds: [SRC_B] },
      ],
    });
    expect(r.success).toBe(true);
  });
  it("rejects perspective citations not attached to the claim", () => {
    const r = PublishClaimInput.safeParse({
      ...baseClaim,
      claimClass: "ikhtilafi",
      commonGround: { en: "Shared ground" },
      perspectives: [
        { school: "shafii", positionText: { en: "p1" }, citationIds: [SRC_A] },
        { school: "hanbali", positionText: { en: "p2" }, citationIds: [SRC_B] },
      ],
    });
    expect(r.success).toBe(false);
  });
  it("rejects a fragment range outside the passage", () => {
    const r = PublishClaimInput.safeParse({ ...baseClaim, sourcePassage: "abc", fragmentStart: 0, fragmentEnd: 10 });
    expect(r.success).toBe(false);
  });
});

describe("forms", () => {
  it("enforces the temporary password policy", () => {
    const base = {
      fullName: "Name",
      title: "Dr.",
      specialization: "Tafsir",
      school: "maliki",
      institution: "Institute",
      email: "Scholar@Example.org",
    };
    expect(ProvisionScholarInput.safeParse({ ...base, temporaryPassword: "short" }).success).toBe(false);
    const ok = ProvisionScholarInput.parse({ ...base, temporaryPassword: "Correct-Horse-42x" });
    expect(ok.email).toBe("scholar@example.org");
  });
  it("rejects a filled honeypot", () => {
    const r = InquiryInput.safeParse({
      name: "Client",
      email: "client@example.org",
      budgetBand: "not_sure",
      message: "We would like to discuss a project.",
      website: "spam",
    });
    expect(r.success).toBe(false);
  });
});

describe("ScholarDashboard", () => {
  it("coerces bigint strings from PostgREST into numbers", () => {
    const r = ScholarDashboard.parse({
      window: "24h",
      scanned_total: "0",
      scanned_by_kind: {},
      scanned_by_platform: {},
      auto_replies: 0,
      pending_alerts: 0,
      my_published: 0,
      my_resolved: 0,
      my_downstream_replies: 0,
      awaiting_my_approval: 0,
    });
    expect(r.scanned_total).toBe(0);
  });
});

describe("sources", () => {
  it("requires a license", () => {
    expect(SourceInput.safeParse({ name: "Corpus", license: "" }).success).toBe(false);
    expect(SourceInput.safeParse({ name: "Corpus", license: "CC BY 4.0", url: "" }).success).toBe(true);
  });
  it("requires surah and ayah for Quran references", () => {
    const base = {
      kind: "quran",
      sourceId: SRC_A,
      reference: "Quran 5:32",
      workTitle: "The Quran",
      textOriginal: "نص",
    };
    expect(PrimarySourceInput.safeParse(base).success).toBe(false);
    expect(PrimarySourceInput.safeParse({ ...base, surah: "5", ayah: "32" }).success).toBe(true);
  });
  it("strips PostgREST filter syntax from search input", () => {
    expect(sanitizeSearch("bukhari,1)*(or=")).toBe("bukhari 1 or");
    expect(sanitizeSearch("Quran 5:32")).toBe("Quran 5:32");
  });
});
