export const acquisitionChannels = [
  "meta_ads",
  "tiktok_ads",
  "google_ads",
  "seo",
  "whatsapp",
] as const;

export type AcquisitionChannel = (typeof acquisitionChannels)[number];
export type BudgetAction = "scale" | "test" | "kill";

export type ChannelDefinition = {
  id: AcquisitionChannel;
  label: string;
  budgetCanBeAutomated: boolean;
};

export type ChannelSnapshot = {
  channel: AcquisitionChannel;
  spentMyr: number;
  pendingSpendMyr: number;
  allocatedBudgetMyr: number;
  leadCount: number;
  qualifiedLeadCount: number;
  salesCount: number;
};

export type ChannelDecision = {
  channel: AcquisitionChannel;
  action: BudgetAction;
  costPerQualifiedLeadMyr: number | null;
  costPerSaleMyr: number | null;
  spentMyr: number;
  pendingSpendMyr: number;
  recommendedMonthlyBudgetMyr: number;
  additionalBudgetMyr: number;
  budgetCanBeAutomated: boolean;
  reason: string;
};

export type BudgetPlan = {
  monthlyBudgetMyr: number;
  targetCostPerQualifiedLeadMyr: number;
  spentMyr: number;
  pendingSpendMyr: number;
  remainingBudgetMyr: number;
  unallocatedAfterPlanMyr: number;
  channels: ChannelDecision[];
};
