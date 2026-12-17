import { coveredStates } from "../lead";
import { TEST_SPEND_MULTIPLIER, TARGET_COST_PER_QUALIFIED_LEAD_MYR } from "./budget-planner";

export type StatePerformance = {
  state: string;
  spendMyr: number;
  pendingSpendMyr: number;
  qualifiedLeadCount: number;
};

export type GeoDecision = {
  state: (typeof coveredStates)[number];
  action: "scale" | "test" | "kill";
  costPerQualifiedLeadMyr: number | null;
  qualifiedLeadCount: number;
};

export function rankGeoTargets(
  performance: StatePerformance[],
  targetCplMyr = TARGET_COST_PER_QUALIFIED_LEAD_MYR,
): GeoDecision[] {
  const totals = new Map<string, { spend: number; leads: number }>();
  for (const row of performance) {
    if (!coveredStates.includes(row.state as (typeof coveredStates)[number])) continue;
    if (
      !Number.isFinite(row.spendMyr) || row.spendMyr < 0 ||
      !Number.isFinite(row.pendingSpendMyr) || row.pendingSpendMyr < 0 ||
      !Number.isInteger(row.qualifiedLeadCount) || row.qualifiedLeadCount < 0
    ) {
      throw new RangeError(`Invalid geo performance for ${row.state}.`);
    }
    const total = totals.get(row.state) ?? { spend: 0, leads: 0 };
    total.spend += row.spendMyr + row.pendingSpendMyr;
    total.leads += row.qualifiedLeadCount;
    totals.set(row.state, total);
  }

  const decisions = coveredStates.map((state) => {
    const total = totals.get(state) ?? { spend: 0, leads: 0 };
    const costPerQualifiedLeadMyr = total.leads > 0
      ? total.spend / total.leads
      : null;
    const action: GeoDecision["action"] = costPerQualifiedLeadMyr === null
      ? total.spend >= targetCplMyr * TEST_SPEND_MULTIPLIER ? "kill" : "test"
      : costPerQualifiedLeadMyr < targetCplMyr
        ? "scale"
        : costPerQualifiedLeadMyr > targetCplMyr
          ? "kill"
          : "test";
    return {
      state,
      action,
      costPerQualifiedLeadMyr,
      qualifiedLeadCount: total.leads,
    };
  });

  const actionOrder = { scale: 0, test: 1, kill: 2 };
  return decisions.sort((left, right) => {
    const byAction = actionOrder[left.action] - actionOrder[right.action];
    if (byAction !== 0) return byAction;
    if (left.costPerQualifiedLeadMyr === null) return 1;
    if (right.costPerQualifiedLeadMyr === null) return -1;
    return left.costPerQualifiedLeadMyr - right.costPerQualifiedLeadMyr;
  });
}
