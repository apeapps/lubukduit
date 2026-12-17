import {
  acquisitionChannels,
  type AcquisitionChannel,
  type BudgetPlan,
  type ChannelDecision,
  type ChannelSnapshot,
} from "./types";

export const MONTHLY_BUDGET_CAP_MYR = 1_000;
export const TARGET_COST_PER_QUALIFIED_LEAD_MYR = 20;
export const TEST_SPEND_MULTIPLIER = 2.3;

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function validateMoney(value: number, label: string) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative amount.`);
  }
}

function testSpendCap(targetCplMyr: number) {
  return money(targetCplMyr * TEST_SPEND_MULTIPLIER);
}

function getChannelDecision(
  channel: ChannelSnapshot,
  budgetCanBeAutomated: boolean,
  targetCplMyr: number,
): ChannelDecision {
  const effectiveSpend = money(channel.spentMyr + channel.pendingSpendMyr);
  const costPerQualifiedLeadMyr = channel.qualifiedLeadCount > 0
    ? money(effectiveSpend / channel.qualifiedLeadCount)
    : null;
  const costPerSaleMyr = channel.salesCount > 0
    ? money(effectiveSpend / channel.salesCount)
    : null;

  if (costPerQualifiedLeadMyr === null) {
    const killAt = testSpendCap(targetCplMyr);
    const action = effectiveSpend >= killAt ? "kill" : "test";
    return {
      channel: channel.channel,
      action,
      costPerQualifiedLeadMyr,
      costPerSaleMyr,
      spentMyr: channel.spentMyr,
      pendingSpendMyr: channel.pendingSpendMyr,
      recommendedMonthlyBudgetMyr: action === "kill" && budgetCanBeAutomated
        ? effectiveSpend
        : channel.allocatedBudgetMyr,
      additionalBudgetMyr: 0,
      budgetCanBeAutomated,
      reason: action === "kill"
        ? `Tiada lead berkualiti selepas spend mencapai RM${killAt.toFixed(2)}.`
        : "Saluran belum ada lead berkualiti; kekalkan ujian kecil sehingga ada hasil atau cap ujian dicapai.",
    };
  }

  if (costPerQualifiedLeadMyr > targetCplMyr) {
    return {
      channel: channel.channel,
      action: "kill",
      costPerQualifiedLeadMyr,
      costPerSaleMyr,
      spentMyr: channel.spentMyr,
      pendingSpendMyr: channel.pendingSpendMyr,
      recommendedMonthlyBudgetMyr: budgetCanBeAutomated
        ? effectiveSpend
        : channel.allocatedBudgetMyr,
      additionalBudgetMyr: 0,
      budgetCanBeAutomated,
      reason: `CPA lead berkualiti RM${costPerQualifiedLeadMyr.toFixed(2)} melebihi sasaran RM${targetCplMyr.toFixed(2)}.`,
    };
  }

  if (costPerQualifiedLeadMyr < targetCplMyr) {
    return {
      channel: channel.channel,
      action: "scale",
      costPerQualifiedLeadMyr,
      costPerSaleMyr,
      spentMyr: channel.spentMyr,
      pendingSpendMyr: channel.pendingSpendMyr,
      recommendedMonthlyBudgetMyr: channel.allocatedBudgetMyr,
      additionalBudgetMyr: 0,
      budgetCanBeAutomated,
      reason: `CPA lead berkualiti RM${costPerQualifiedLeadMyr.toFixed(2)} di bawah sasaran RM${targetCplMyr.toFixed(2)}.`,
    };
  }

  return {
    channel: channel.channel,
    action: "test",
    costPerQualifiedLeadMyr,
    costPerSaleMyr,
    spentMyr: channel.spentMyr,
    pendingSpendMyr: channel.pendingSpendMyr,
    recommendedMonthlyBudgetMyr: channel.allocatedBudgetMyr,
    additionalBudgetMyr: 0,
    budgetCanBeAutomated,
    reason: `CPA lead berkualiti tepat pada sasaran RM${targetCplMyr.toFixed(2)}; kekalkan dan ukur semula.`,
  };
}

function splitWeightedBudget(
  amountMyr: number,
  channelIndexes: number[],
  decisions: ChannelDecision[],
  targetCplMyr: number,
) {
  let remaining = money(amountMyr);
  let openIndexes = [...channelIndexes];
  const maxStep = testSpendCap(targetCplMyr);

  while (remaining >= 0.01 && openIndexes.length > 0) {
    const weightTotal = openIndexes.reduce((total, index) => {
      const cpl = decisions[index].costPerQualifiedLeadMyr ?? targetCplMyr;
      return total + 1 / Math.max(cpl, 0.01);
    }, 0);
    let distributed = 0;

    for (const index of openIndexes) {
      const decision = decisions[index];
      const cpl = decision.costPerQualifiedLeadMyr ?? targetCplMyr;
      const weight = 1 / Math.max(cpl, 0.01);
      const room = money(maxStep - decision.additionalBudgetMyr);
      const share = money(remaining * (weight / weightTotal));
      const addition = Math.min(room, share);
      decision.additionalBudgetMyr = money(decision.additionalBudgetMyr + addition);
      distributed = money(distributed + addition);
    }

    if (distributed < 0.01) break;
    remaining = money(remaining - distributed);
    openIndexes = openIndexes.filter(
      (index) => decisions[index].additionalBudgetMyr < maxStep,
    );
  }
}

export function planMonthlyBudget(
  snapshots: ChannelSnapshot[],
  monthlyBudgetMyr = MONTHLY_BUDGET_CAP_MYR,
  targetCplMyr = TARGET_COST_PER_QUALIFIED_LEAD_MYR,
): BudgetPlan {
  validateMoney(monthlyBudgetMyr, "Monthly budget");
  validateMoney(targetCplMyr, "Target cost per qualified lead");
  if (monthlyBudgetMyr > MONTHLY_BUDGET_CAP_MYR) {
    throw new RangeError(`Monthly budget cannot exceed RM${MONTHLY_BUDGET_CAP_MYR}.`);
  }
  if (targetCplMyr === 0) {
    throw new RangeError("Target cost per qualified lead must be greater than zero.");
  }

  const seen = new Set<AcquisitionChannel>();
  const definitions = new Map(
    acquisitionChannels.map((channel) => [
      channel,
      channel === "seo" || channel === "whatsapp",
    ]),
  );
  for (const snapshot of snapshots) {
    if (seen.has(snapshot.channel)) {
      throw new Error(`Duplicate channel snapshot: ${snapshot.channel}.`);
    }
    seen.add(snapshot.channel);
    validateMoney(snapshot.spentMyr, `${snapshot.channel} spend`);
    validateMoney(snapshot.pendingSpendMyr, `${snapshot.channel} pending spend`);
    validateMoney(snapshot.allocatedBudgetMyr, `${snapshot.channel} allocation`);
    if (
      !Number.isInteger(snapshot.leadCount) ||
      !Number.isInteger(snapshot.qualifiedLeadCount) ||
      !Number.isInteger(snapshot.salesCount) ||
      snapshot.leadCount < 0 ||
      snapshot.qualifiedLeadCount < 0 ||
      snapshot.salesCount < 0 ||
      snapshot.qualifiedLeadCount > snapshot.leadCount
    ) {
      throw new RangeError(`${snapshot.channel} lead and sales counts are invalid.`);
    }
  }

  const committedBeforePlan = snapshots.reduce((total, snapshot) => {
    const effectiveSpend = snapshot.spentMyr + snapshot.pendingSpendMyr;
    return total + Math.max(snapshot.allocatedBudgetMyr, effectiveSpend);
  }, 0);
  if (committedBeforePlan > monthlyBudgetMyr) {
    throw new RangeError(
      "Current spend and channel commitments exceed the monthly cap; planner stopped.",
    );
  }

  const decisions = snapshots.map((snapshot) =>
    getChannelDecision(
      snapshot,
      !definitions.get(snapshot.channel),
      targetCplMyr,
    ),
  );
  const spentMyr = money(snapshots.reduce((total, item) => total + item.spentMyr, 0));
  const pendingSpendMyr = money(
    snapshots.reduce((total, item) => total + item.pendingSpendMyr, 0),
  );
  const remainingBudgetMyr = money(
    Math.max(0, monthlyBudgetMyr - spentMyr - pendingSpendMyr),
  );

  const reservedAfterDecision = decisions.reduce((total, decision) => {
    const currentSnapshot = snapshots.find((item) => item.channel === decision.channel);
    if (!currentSnapshot) return total;
    const canPause = decision.budgetCanBeAutomated;
    const isKilled = decision.action === "kill" && canPause;
    if (isKilled) return total;
    const effectiveSpend = decision.spentMyr + decision.pendingSpendMyr;
    return total + Math.max(0, currentSnapshot.allocatedBudgetMyr - effectiveSpend);
  }, 0);
  let allocatableMyr = money(
    Math.max(0, remainingBudgetMyr - reservedAfterDecision),
  );

  const testIndexes = decisions
    .map((decision, index) => decision.action === "test" ? index : -1)
    .filter((index) => index >= 0);
  const pilotCapMyr = testSpendCap(targetCplMyr);

  for (const index of testIndexes) {
    const snapshot = snapshots.find((item) => item.channel === decisions[index].channel);
    if (!snapshot) continue;
    const additionalNeeded = Math.max(0, pilotCapMyr - snapshot.allocatedBudgetMyr);
    const addition = money(Math.min(additionalNeeded, allocatableMyr));
    decisions[index].additionalBudgetMyr = addition;
    allocatableMyr = money(allocatableMyr - addition);
  }

  const scaleIndexes = decisions
    .map((decision, index) => decision.action === "scale" ? index : -1)
    .filter((index) => index >= 0);
  splitWeightedBudget(allocatableMyr, scaleIndexes, decisions, targetCplMyr);

  for (const decision of decisions) {
    const snapshot = snapshots.find((item) => item.channel === decision.channel);
    if (!snapshot) continue;
    if (decision.action === "kill" && decision.budgetCanBeAutomated) {
      decision.recommendedMonthlyBudgetMyr = money(
        decision.spentMyr + decision.pendingSpendMyr,
      );
      continue;
    }
    decision.recommendedMonthlyBudgetMyr = money(
      snapshot.allocatedBudgetMyr + decision.additionalBudgetMyr,
    );
  }

  const committedAfterPlan = decisions.reduce((total, decision) => {
    return total + Math.max(
      decision.recommendedMonthlyBudgetMyr,
      decision.spentMyr + decision.pendingSpendMyr,
    );
  }, 0);
  if (committedAfterPlan > monthlyBudgetMyr + 0.001) {
    throw new Error("Budget plan exceeded the monthly cap; no plan may be applied.");
  }

  return {
    monthlyBudgetMyr,
    targetCostPerQualifiedLeadMyr: targetCplMyr,
    spentMyr,
    pendingSpendMyr,
    remainingBudgetMyr,
    unallocatedAfterPlanMyr: money(Math.max(0, monthlyBudgetMyr - committedAfterPlan)),
    channels: decisions,
  };
}
