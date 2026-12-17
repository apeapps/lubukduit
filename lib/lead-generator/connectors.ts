import type { AcquisitionChannel } from "@/lib/lead-generator/types";

export type ChannelPerformance = {
  channel: AcquisitionChannel;
  campaignId: string;
  state: string;
  spendMyr: number;
  pendingSpendMyr: number;
  leadCount: number;
  qualifiedLeadCount: number;
  salesCount: number;
};

export type NormalizedLeadEvent = {
  externalLeadId: string;
  channel: AcquisitionChannel;
  campaignId: string;
  campaignName: string | null;
  name: string;
  whatsapp: string;
  address: string;
  state: string;
  consent: boolean;
  consentAt: string | null;
};

export interface MarketingConnector {
  readonly channel: AcquisitionChannel;
  fetchPerformance(periodStart: string, periodEnd: string): Promise<ChannelPerformance[]>;
  fetchOptInLeads(since: string): Promise<NormalizedLeadEvent[]>;
  setMonthlyBudget(campaignId: string, budgetMyr: number): Promise<void>;
  pauseCampaign(campaignId: string): Promise<void>;
}

export class ConnectorNotConfiguredError extends Error {
  constructor(channel: AcquisitionChannel) {
    super(`The ${channel} connector is not configured.`);
    this.name = "ConnectorNotConfiguredError";
  }
}

export function requireConnector(
  registry: Partial<Record<AcquisitionChannel, MarketingConnector>>,
  channel: AcquisitionChannel,
): MarketingConnector {
  const connector = registry[channel];
  if (!connector) throw new ConnectorNotConfiguredError(channel);
  return connector;
}
