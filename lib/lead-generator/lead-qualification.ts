import { coveredStates } from "../lead";

export type CoverageResult = "covered" | "not_covered" | "unknown";
export type LeadQualityStatus = "genuine" | "not_genuine" | "pending";

export type ImportedLead = {
  name: string;
  whatsapp: string;
  address: string;
  state: string;
  consent: boolean;
  consentAt: string | null;
  coverage: CoverageResult;
  duplicate: boolean;
};

export type LeadQualityAssessment = {
  status: LeadQualityStatus;
  safeToStore: boolean;
  normalizedWhatsapp: string | null;
  reasons: string[];
};

function normalizeWhatsapp(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 13 ? digits : null;
}

export function assessImportedLead(lead: ImportedLead): LeadQualityAssessment {
  const reasons: string[] = [];
  const hasConsentDate = lead.consentAt !== null &&
    Number.isFinite(Date.parse(lead.consentAt)) &&
    Date.parse(lead.consentAt) <= Date.now();
  const safeToStore = lead.consent && hasConsentDate;

  if (!safeToStore) {
    return {
      status: "not_genuine",
      safeToStore: false,
      normalizedWhatsapp: null,
      reasons: ["Tiada persetujuan yang sah; data peribadi tidak disimpan."],
    };
  }

  const phone = normalizeWhatsapp(lead.whatsapp);
  if (lead.name.trim().length < 2) reasons.push("Nama tidak lengkap.");
  if (!phone) reasons.push("Nombor WhatsApp tidak sah.");
  if (lead.address.trim().length < 5) reasons.push("Alamat tidak lengkap.");
  if (lead.duplicate) reasons.push("Lead pendua.");
  if (!coveredStates.includes(lead.state as (typeof coveredStates)[number])) {
    reasons.push("Negeri di luar kawasan sasaran.");
  }
  if (lead.coverage === "not_covered") reasons.push("Coverage tidak tersedia di alamat ini.");

  if (reasons.length > 0) {
    return {
      status: "not_genuine",
      safeToStore: true,
      normalizedWhatsapp: phone,
      reasons,
    };
  }

  if (lead.coverage === "unknown") {
    return {
      status: "pending",
      safeToStore: true,
      normalizedWhatsapp: phone,
      reasons: ["Semakan coverage belum disahkan."],
    };
  }

  return {
    status: "genuine",
    safeToStore: true,
    normalizedWhatsapp: phone,
    reasons: ["Persetujuan, maklumat asas, kawasan dan coverage disahkan."],
  };
}
