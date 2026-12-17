import { describe, expect, it } from "vitest";
import { rankGeoTargets } from "./geo-planner";

describe("rankGeoTargets", () => {
  it("ranks states by qualified lead cost and leaves unmeasured states in test", () => {
    const result = rankGeoTargets([
      { state: "Sabah", spendMyr: 30, pendingSpendMyr: 0, qualifiedLeadCount: 2 },
      { state: "Johor", spendMyr: 60, pendingSpendMyr: 0, qualifiedLeadCount: 2 },
    ]);

    expect(result[0]).toMatchObject({ state: "Sabah", action: "scale", costPerQualifiedLeadMyr: 15 });
    expect(result.find((item) => item.state === "Johor")?.action).toBe("kill");
    expect(result.find((item) => item.state === "Sarawak")?.action).toBe("test");
  });

  it("does not rank outside the configured service states", () => {
    const result = rankGeoTargets([
      { state: "Kuala Lumpur", spendMyr: 0, pendingSpendMyr: 0, qualifiedLeadCount: 0 },
    ]);

    expect(result.some((item) => item.state === "Kuala Lumpur")).toBe(false);
    expect(result).toHaveLength(8);
  });
});
