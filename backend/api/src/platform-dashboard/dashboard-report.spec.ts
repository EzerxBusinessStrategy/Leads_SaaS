import { describe, expect, it } from "vitest";
import {
  buildPlatformDashboard,
  buildPlatformSignals,
  parseTenantRecords,
  platformTone,
  readDashboardFilters,
  readIndustryUpdate,
  readTenantDraft,
  readCompanyKey,
  formatTenantCode,
  readTenantCode,
  readTenantId,
  type PlatformTenantRecord,
} from "./dashboard-report.js";

const now = new Date("2026-12-11T12:00:00.000Z");

function tenant(overrides: Partial<PlatformTenantRecord> = {}): PlatformTenantRecord {
  return {
    id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
    tenantCode: "0000271",
    subscriptionCode: "SUB-000001",
    name: "North Clinic",
    slug: "north-clinic",
    status: "active",
    planName: "Growth",
    billingInterval: "monthly",
    ownerName: "Ada North",
    ownerEmail: "ada@north.example",
    monthlyAmountMinor: 499900,
    renewalAt: null,
    createdAt: "2026-12-01T09:00:00.000Z",
    industry: null,
    adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
    adminName: "Ada North",
    adminEmail: "ada@north.example",
    ...overrides,
  };
}

describe("platform dashboard report", () => {
  it("calculates revenue from active tenants and keeps trials out of monthly revenue", () => {
    const report = buildPlatformDashboard(
      [
        tenant(),
        tenant({
          id: "8b1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f52",
          name: "Trial Lab",
          slug: "trial-lab",
          status: "trial",
          planName: "Starter",
          monthlyAmountMinor: 149900,
          billingInterval: "annual",
          createdAt: "2026-11-01T09:00:00.000Z",
          renewalAt: "2026-12-20T00:00:00.000Z",
          adminId: "9c1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f53",
          adminEmail: "lab@trial.example",
          ownerEmail: "lab@trial.example",
        }),
      ],
      { from: null, to: null, lifecycle: "all", interval: "all", cohort: "all", plan: null },
      now,
    );

    expect(report.metrics).toEqual({
      registeredCompanies: 2,
      activeCompanies: 1,
      activeSubscriptions: 1,
      monthlyRecurringRevenueMinor: 499900,
      arrRunRateMinor: 499900 * 12,
    });
    expect(report.revenueSeries.at(-1)?.amountMinor).toBe(499900);
    expect(report.revenueSeries.at(-2)?.amountMinor).toBe(0);
    expect(report.acquisitionSeries.at(-1)?.count).toBe(1);
    expect(report.acquisitionSeries.at(-2)?.count).toBe(1);
    expect(report.planRevenue.find((item) => item.name === "Growth")).toEqual({ name: "Growth", count: 1, amountMinor: 499900 });
    expect(report.renewalsDue).toBe(1);
    expect(report.rates).toEqual({ activePercent: 50, trialPercent: 50 });
    expect(report.recentlyRegistered.map((item) => item.name)).toEqual(["North Clinic", "Trial Lab"]);
    expect(report.upcomingRenewals.map((item) => item.name)).toEqual(["Trial Lab"]);
    expect(report.health).toEqual({ database: "connected", tenantCount: 2 });
    expect(report.lifecycle.find((item) => item.status === "suspended")?.count).toBe(0);
  });

  it("applies registration, lifecycle, and plan filters", () => {
    const filters = readDashboardFilters({
      from: "2026-12-01",
      to: "2026-12-11",
      lifecycle: "active",
      plan: "Growth",
    });
    expect(typeof filters).not.toBe("string");
    if (typeof filters === "string") return;

    const report = buildPlatformDashboard(
      [tenant(), tenant({ id: "other", name: "Old", slug: "old", createdAt: "2026-01-01T00:00:00.000Z", adminId: "other-admin" })],
      filters,
      now,
    );
    expect(report.metrics.registeredCompanies).toBe(1);
    expect(report.recentlyRegistered[0]?.name).toBe("North Clinic");
  });

  it("treats registration dates as IST calendar days", () => {
    const lateUtc = tenant({
      createdAt: "2026-11-30T20:00:00.000Z",
      name: "Late UTC Clinic",
      slug: "late-utc-clinic",
    });
    const filters = readDashboardFilters({ from: "2026-12-01", to: "2026-12-01" });
    expect(typeof filters).not.toBe("string");
    if (typeof filters === "string") return;

    const report = buildPlatformDashboard([lateUtc], filters, now);
    expect(report.metrics.registeredCompanies).toBe(1);
    expect(report.acquisitionSeries.find((item) => item.label === "Dec 1")?.count).toBe(1);
  });

  it("rejects an incomplete tenant administrator", () => {
    expect(readTenantDraft({ company: "North Clinic", owner: "", email: "ada@north.example", plan: "Growth" })).toBe(
      "Complete the company, administrator, email, and plan.",
    );
  });

  it("requires a temporary password of at least 12 characters", () => {
    expect(
      readTenantDraft({
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        mobile: "9876543210",
        plan: "Growth",
        temporaryPassword: "short",
      }),
    ).toBe("Enter a temporary password of at least 12 characters.");
    expect(
      readTenantDraft({
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        mobile: "9876543210",
        plan: "Growth",
        temporaryPassword: "TempPassw0rd!",
      }),
    ).toMatchObject({
      temporaryPassword: "TempPassw0rd!",
      industry: null,
      mobile: "+919876543210",
    });
    expect(
      readTenantDraft({
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        mobile: "+919876543210",
        plan: "Growth",
        industry: "  Healthcare services  ",
        temporaryPassword: "TempPassw0rd!",
      }),
    ).toMatchObject({ industry: "Healthcare services" });
    expect(
      readTenantDraft({
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        mobile: "9876543210",
        plan: "Growth",
        industry: "x".repeat(81),
        temporaryPassword: "TempPassw0rd!",
      }),
    ).toBe("Industry must be 80 characters or fewer.");
    expect(
      readTenantDraft({
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        plan: "Growth",
        temporaryPassword: "TempPassw0rd!",
      }),
    ).toBe("Enter a valid administrator mobile number.");
    expect(
      readTenantDraft({
        id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        mobile: "9876543210",
        plan: "Growth",
        temporaryPassword: "TempPassw0rd!",
      }),
    ).toBe("Tenant ID is assigned automatically.");
    expect(
      readTenantDraft({
        tenantCode: "0000279",
        company: "North Clinic",
        owner: "Ada North",
        email: "ada@north.example",
        mobile: "9876543210",
        plan: "Growth",
        temporaryPassword: "TempPassw0rd!",
      }),
    ).toBe("Tenant ID is assigned automatically.");
  });

  it("accepts an industry update for a stored company record", () => {
    expect(readTenantId("ef6bb205-5864-4cce-b33b-edbfcd88ddb3")).toBe("ef6bb205-5864-4cce-b33b-edbfcd88ddb3");
    expect(readTenantId("not-a-company")).toBe("");
    expect(readTenantCode("0000271")).toBe("0000271");
    expect(readTenantCode("0000270")).toBe("");
    expect(readCompanyKey("0000271")).toBe("0000271");
    expect(readCompanyKey("SUB-000001")).toBe("SUB-000001");
    expect(readCompanyKey("not-a-company")).toBe("");
    expect(formatTenantCode(1)).toBe("0000271");
    expect(formatTenantCode(9)).toBe("0000279");
    expect(formatTenantCode(10)).toBe("0001271");
    expect(formatTenantCode(91)).toBe("0010271");
    expect(readIndustryUpdate({ industry: " Healthcare services " })).toEqual({ industry: "Healthcare services" });
    expect(readIndustryUpdate({ industry: "" })).toEqual({ industry: null });
    expect(readIndustryUpdate({ industry: "x".repeat(81) })).toBe("Industry must be 80 characters or fewer.");
  });

  it("drops malformed database rows", () => {
    expect(parseTenantRecords([{ id: "x" }, tenant(), tenant()])).toHaveLength(1);
    expect(
      parseTenantRecords([
        { ...tenant(), tenantCode: "bad" },
        tenant(),
        tenant({ id: "8b1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f52", tenantCode: "0000271" }),
      ]),
    ).toHaveLength(1);
  });

  it("turns the platform status green only when every service is connected", () => {
    expect(platformTone([
      { name: "PostgreSQL", state: "connected", detail: "ok" },
      { name: "Object storage", state: "connected", detail: "ok" },
    ])).toBe("green");
    expect(platformTone([
      { name: "PostgreSQL", state: "connected", detail: "ok" },
      { name: "Email delivery", state: "not_connected", detail: "missing" },
    ])).toBe("orange");
    expect(platformTone([
      { name: "PostgreSQL", state: "down", detail: "failed" },
      { name: "Object storage", state: "down", detail: "failed" },
    ])).toBe("red");
    expect(platformTone([
      { name: "PostgreSQL", state: "down", detail: "failed" },
      { name: "Object storage", state: "connected", detail: "ok" },
    ])).toBe("red");
  });

  it("builds notifications from stored tenant activity", () => {
    const signals = buildPlatformSignals(
      [tenant({ createdAt: "2026-12-01T09:00:00.000Z", renewalAt: "2026-12-20T00:00:00.000Z" })],
      [{ name: "PostgreSQL", state: "connected", detail: "ok" }],
      now,
    );
    expect(signals.notifications.map((item) => item.title)).toEqual([
      "North Clinic renewal is due",
      "North Clinic registered",
    ]);
  });
});
