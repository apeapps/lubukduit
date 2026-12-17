export const coveredStates = [
  "Sabah",
  "Sarawak",
  "Terengganu",
  "Selangor",
  "Kelantan",
  "Johor",
  "Melaka",
  "Negeri Sembilan",
] as const;

export type LeadSource =
  | "meta_ads"
  | "tiktok_ads"
  | "google_ads"
  | "seo"
  | "whatsapp"
  | "legacy"
  | "unknown";

export type Lead = {
  id: string;
  name: string;
  whatsapp: string;
  address: string;
  state: string;
  created_at: string;
  sold_at: string | null;
  screening_status: "pending" | "genuine" | "not_genuine";
  screening_reason: string | null;
  source_channel: LeadSource;
};
