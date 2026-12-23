import { describe, expect, it } from "vitest";
import { formatPlanPrice, parsePlatformPlanList, planDirectoryRow } from "./plan-directory";

describe("plan directory", () => {
  it("parses live plan catalog rows", () => {
    const plans = parsePlatformPlanList({
      plans: [
        { name: "Starter", monthlyAmountMinor: 149900, active: true, tenantCount: 1 },
        { name: "Enterprise", monthlyAmountMinor: 0, active: true, tenantCount: 0 },
      ],
    });
    expect(plans).toHaveLength(2);
    expect(planDirectoryRow(plans[0]!)).toMatchObject({
      id: "Starter",
      plan: "Starter",
      status: "Active",
      companies: "1",
    });
    expect(formatPlanPrice(0)).toBe("Contract-based");
    expect(formatPlanPrice(149900)).toContain("1,499");
  });
});
