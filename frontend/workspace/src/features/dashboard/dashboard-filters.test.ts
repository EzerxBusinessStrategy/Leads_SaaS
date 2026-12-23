import { describe, expect, it } from "vitest";
import {
  advancedFilterCount,
  buildDashboardQuery,
  dashboardDateRange,
  dashboardFilterError,
  emptyDashboardFilters,
  hasActiveDashboardFilters,
} from "./dashboard-filters";

const now = new Date(2026, 11, 21, 10, 0, 0);

describe("dashboard filters", () => {
  it("sends only the timezone when no filter is active", () => {
    expect(buildDashboardQuery(emptyDashboardFilters, "Asia/Kolkata", now)).toBe("timezone=Asia%2FKolkata");
    expect(hasActiveDashboardFilters(emptyDashboardFilters)).toBe(false);
  });

  it("builds an inclusive rolling date range from presets", () => {
    expect(dashboardDateRange({ ...emptyDashboardFilters, datePreset: "7" }, now)).toEqual({
      from: "2026-12-15",
      to: "",
    });
    expect(dashboardDateRange({ ...emptyDashboardFilters, datePreset: "30" }, now).from).toBe("2026-11-22");
  });

  it("passes custom ranges and advanced filters through the query", () => {
    const query = new URLSearchParams(
      buildDashboardQuery(
        {
          ...emptyDashboardFilters,
          datePreset: "custom",
          customFrom: "2026-01-01",
          customTo: "2026-02-01",
          owner: "owner-1",
          status: "Qualified",
          source: "Website",
          minAmount: "100",
          maxAmount: "900.50",
        },
        "UTC",
        now,
      ),
    );
    expect(Object.fromEntries(query)).toEqual({
      from: "2026-01-01",
      to: "2026-02-01",
      owner: "owner-1",
      status: "Qualified",
      source: "Website",
      minAmount: "100",
      maxAmount: "900.50",
      timezone: "UTC",
    });
  });

  it("counts advanced filters and detects active state", () => {
    const state = { ...emptyDashboardFilters, owner: "a", minAmount: "5" };
    expect(advancedFilterCount(state)).toBe(2);
    expect(hasActiveDashboardFilters(state)).toBe(true);
  });

  it("rejects inverted ranges and malformed amounts", () => {
    expect(
      dashboardFilterError({ ...emptyDashboardFilters, datePreset: "custom", customFrom: "2026-02-01", customTo: "2026-01-01" }),
    ).toMatch(/start date/);
    expect(dashboardFilterError({ ...emptyDashboardFilters, minAmount: "abc" })).toMatch(/positive amounts/);
    expect(dashboardFilterError({ ...emptyDashboardFilters, minAmount: "10", maxAmount: "5" })).toMatch(/minimum/);
    expect(dashboardFilterError(emptyDashboardFilters)).toBeNull();
  });
});
