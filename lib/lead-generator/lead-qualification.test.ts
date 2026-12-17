import { describe, expect, it } from "vitest";
import { assessImportedLead, type ImportedLead } from "./lead-qualification";

const consentAt = "2026-12-17T10:00:00.000Z";

function lead(overrides: Partial<ImportedLead> = {}): ImportedLead {
  return {
    name: "Aminah Ali",
    whatsapp: "012-345 6789",
    address: "12, Jalan Damai, 88000",
    state: "Sabah",
    consent: true,
    consentAt,
    coverage: "covered" as const,
    duplicate: false,
    ...overrides,
  };
}

describe("assessImportedLead", () => {
  it("marks an opted-in, unique lead as genuine only after coverage is verified", () => {
    expect(assessImportedLead(lead()).status).toBe("genuine");
    expect(assessImportedLead(lead({ coverage: "unknown" })).status).toBe("pending");
  });

  it("does not store personal data when consent is missing", () => {
    const result = assessImportedLead(lead({ consent: false, consentAt: null }));

    expect(result.safeToStore).toBe(false);
    expect(result.normalizedWhatsapp).toBeNull();
  });

  it("separates duplicate leads from qualified leads", () => {
    const result = assessImportedLead(lead({ duplicate: true }));

    expect(result.status).toBe("not_genuine");
    expect(result.reasons).toContain("Lead pendua.");
  });
});
