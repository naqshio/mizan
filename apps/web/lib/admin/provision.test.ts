import { describe, expect, it, vi } from "vitest";
import type { ProvisionScholarInput } from "@mizan/shared";
import { provisionScholar, type ProvisioningGateway } from "./provision";

const input: ProvisionScholarInput = {
  fullName: "Test Scholar",
  title: "Dr.",
  specialization: "Hadith sciences",
  school: "hanafi_deobandi",
  institution: "Test University",
  email: "scholar@example.org",
  temporaryPassword: "Temporary-Pass-42",
};

function gateway(overrides: Partial<ProvisioningGateway> = {}): ProvisioningGateway {
  return {
    createAuthUser: vi.fn(async () => ({ id: "user-1" })),
    deleteAuthUser: vi.fn(async () => undefined),
    insertProfile: vi.fn(async () => null),
    insertScholar: vi.fn(async () => null),
    audit: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe("provisionScholar", () => {
  it("creates the user, profile, scholar and audit entry", async () => {
    const g = gateway();
    const result = await provisionScholar(g, input, "admin-1");
    expect(result.ok).toBe(true);
    expect(g.insertScholar).toHaveBeenCalledWith(expect.objectContaining({ id: "user-1", created_by: "admin-1" }));
    expect(g.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "provision_scholar", entity_id: "user-1" }));
    expect(g.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("does not roll back when the auth user was never created", async () => {
    const g = gateway({ createAuthUser: vi.fn(async () => ({ error: "exists" })) });
    const result = await provisionScholar(g, input, "admin-1");
    expect(result).toEqual({ ok: false, error: "exists" });
    expect(g.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("rolls back the auth user when the profile insert fails", async () => {
    const g = gateway({ insertProfile: vi.fn(async () => "duplicate email") });
    const result = await provisionScholar(g, input, "admin-1");
    expect(result.ok).toBe(false);
    expect(g.deleteAuthUser).toHaveBeenCalledWith("user-1");
    expect(g.insertScholar).not.toHaveBeenCalled();
  });

  it("rolls back the auth user when the scholar insert fails", async () => {
    const g = gateway({ insertScholar: vi.fn(async () => "check violation") });
    const result = await provisionScholar(g, input, "admin-1");
    expect(result.ok).toBe(false);
    expect(g.deleteAuthUser).toHaveBeenCalledWith("user-1");
    expect(g.audit).not.toHaveBeenCalled();
  });
});
