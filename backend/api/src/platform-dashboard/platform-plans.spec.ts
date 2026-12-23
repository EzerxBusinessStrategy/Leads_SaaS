import { describe, expect, it } from "vitest";
import {
  parsePlatformPlanRecords,
  planRpcError,
  readPlanDraft,
  readPlanUpdate,
} from "./platform-plans.js";

describe("platform plans", () => {
  it("parses catalog rows from the list RPC payload", () => {
    expect(
      parsePlatformPlanRecords([
        { name: "Starter", monthlyAmountMinor: 149900, active: true, tenantCount: 2 },
        { name: "Growth", monthlyAmountMinor: 499900, active: false, tenantCount: 0 },
        { name: "Starter", monthlyAmountMinor: 149900, active: true, tenantCount: 9 },
      ]),
    ).toEqual([
      { name: "Starter", monthlyAmountMinor: 149900, active: true, tenantCount: 2 },
      { name: "Growth", monthlyAmountMinor: 499900, active: false, tenantCount: 0 },
    ]);
  });

  it("accepts rupee amounts for create drafts", () => {
    expect(readPlanDraft({ name: " Scale ", monthlyAmountRupees: "2499.50", active: true })).toEqual({
      name: "Scale",
      monthlyAmountMinor: 249950,
      active: true,
    });
    expect(readPlanDraft({ name: "", monthlyAmountMinor: 100 })).toBe(
      "Enter a plan name up to 80 characters.",
    );
  });

  it("requires amount and active for updates", () => {
    expect(readPlanUpdate({ monthlyAmountMinor: 1000, active: false })).toEqual({
      monthlyAmountMinor: 1000,
      active: false,
    });
    expect(readPlanUpdate({ monthlyAmountMinor: 1000 })).toBe("Choose whether the plan is active.");
  });

  it("maps RPC conflict codes to operator messages", () => {
    expect(planRpcError({ code: "23505", message: "plan_exists" })).toMatch(/already exists/i);
    expect(planRpcError({ code: "23503", message: "plan_in_use" })).toMatch(/assigned/i);
    expect(planRpcError({ code: "P0002", message: "plan_not_found" })).toMatch(/not found/i);
  });
});
