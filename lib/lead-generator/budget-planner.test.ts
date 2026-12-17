import { describe, expect, it } from "vitest";
import { planMonthlyBudget } from "./budget-planner";
import type { AcquisitionChannel, ChannelSnapshot } from "./types";

const channels: AcquisitionChannel[] = [
  "meta_ads",
  "tiktok_ads",
  "google_ads",
  "seo",
  "whatsapp",
];

function snapshot(
  channel: AcquisitionChannel,
  overrides: Partial<ChannelSnapshot> = {},
): ChannelSnapshot {
  return {
    channel,
    spentMyr: 0,
    pendingSpendMyr: 0,
    allocatedBudgetMyr: 0,
    leadCount: 0,
    qualifiedLeadCount: 0,
    salesCount: 0,
    ...overrides,
  };
}

describe("planMonthlyBudget", () => {
  it("starts untested channels with small test budgets and stays within the cap", () => {
    const plan = planMonthlyBudget(channels.map((channel) => snapshot(channel)));

    expect(plan.channels.every((item) => item.action === "test")).toBe(true);
    expect(plan.channels.reduce((sum, item) => sum + item.additionalBudgetMyr, 0)).toBe(230);
    expect(plan.channels.reduce((sum, item) => sum + item.recommendedMonthlyBudgetMyr, 0))
      .toBeLessThanOrEqual(1_000);
    expect(plan.unallocatedAfterPlanMyr).toBe(770);
  });

  it("scales a channel under the qualified-lead CPA target", () => {
    const plan = planMonthlyBudget([
      snapshot("meta_ads", {
        spentMyr: 10,
        allocatedBudgetMyr: 10,
        leadCount: 2,
        qualifiedLeadCount: 2,
      }),
    ]);

    expect(plan.channels[0].costPerQualifiedLeadMyr).toBe(5);
    expect(plan.channels[0].action).toBe("scale");
    expect(plan.channels[0].additionalBudgetMyr).toBe(46);
  });

  it("kills an over-target channel and keeps sales CPA separate", () => {
    const plan = planMonthlyBudget([
      snapshot("meta_ads", {
        spentMyr: 50,
        allocatedBudgetMyr: 100,
        leadCount: 2,
        qualifiedLeadCount: 2,
        salesCount: 1,
      }),
    ]);

    expect(plan.channels[0].costPerQualifiedLeadMyr).toBe(25);
    expect(plan.channels[0].costPerSaleMyr).toBe(50);
    expect(plan.channels[0].action).toBe("kill");
    expect(plan.channels[0].recommendedMonthlyBudgetMyr).toBe(50);
  });

  it("kills a channel that reaches the test cap without qualified leads", () => {
    const plan = planMonthlyBudget([
      snapshot("tiktok_ads", { spentMyr: 46, allocatedBudgetMyr: 100 }),
    ]);

    expect(plan.channels[0].action).toBe("kill");
    expect(plan.channels[0].costPerQualifiedLeadMyr).toBeNull();
  });

  it("never accepts a monthly budget above RM1,000", () => {
    expect(() => planMonthlyBudget([], 1_001)).toThrow(/cannot exceed RM1000/);
  });

  it("stops planning when current channel commitments already exceed the cap", () => {
    expect(() => planMonthlyBudget([
      snapshot("meta_ads", { allocatedBudgetMyr: 900 }),
      snapshot("google_ads", { allocatedBudgetMyr: 200 }),
    ])).toThrow(/commitments exceed the monthly cap/);
  });
});
