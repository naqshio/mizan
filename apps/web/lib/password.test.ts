import { describe, expect, it } from "vitest";
import { ProvisionScholarInput } from "@mizan/shared";
import { generateTemporaryPassword, scholarSlug } from "./password";

describe("generateTemporaryPassword", () => {
  it("always satisfies the provisioning policy", () => {
    for (let i = 0; i < 200; i += 1) {
      const password = generateTemporaryPassword();
      expect(ProvisionScholarInput.shape.temporaryPassword.safeParse(password).success).toBe(true);
    }
  });
  it("never goes below 14 characters", () => {
    expect(generateTemporaryPassword(4)).toHaveLength(14);
  });
});

describe("scholarSlug", () => {
  it("produces a slug accepted by the database check", () => {
    expect(scholarSlug("Dr. Ḥasan Al-Bannā")).toMatch(/^[a-z0-9-]{3,60}$/);
  });
  it("falls back when the name has no latin characters", () => {
    expect(scholarSlug("محمد")).toMatch(/^scholar-[0-9a-f]{4}$/);
  });
});
