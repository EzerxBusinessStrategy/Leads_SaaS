import { describe, expect, it } from "vitest";
import { filterDashboardLeads } from "./dashboard-filtering";
import type { DemoRecord } from "./mock-data";

const leads: DemoRecord[] = [
  {
    id: "LD-1",
    name: "Northstar",
    detail: "Clinic",
    status: "Qualified",
    owner: "Aarav Shah",
    amount: 120000,
    updated: "Today",
    kind: "Lead",
    leadDetails: {
      firstName: "Aarav",
      lastName: "Rao",
      email: "aarav@example.demo",
      phone: "",
      purpose: "Clinic workflow",
      requestFor: "CareTrack Pro",
      organization: "Northstar",
      address: "Pune",
      createdAt: "2026-12-01T10:42:00+05:30",
      whatsappStatus: "Not sent",
      countryIso: "IN",
      origin: "Website",
    },
  },
  {
    id: "LD-2",
    name: "Meridian",
    detail: "Diagnostics",
    status: "Contacted",
    owner: "Mira Patel",
    amount: 80000,
    updated: "Yesterday",
    kind: "Lead",
    leadDetails: {
      firstName: "Mira",
      lastName: "Rao",
      email: "mira@example.demo",
      phone: "",
      purpose: "Diagnostics",
      requestFor: "Annual plan",
      organization: "Meridian",
      address: "Mumbai",
      createdAt: "2026-11-30T09:18:00+05:30",
      whatsappStatus: "Not sent",
      countryIso: "IN",
      origin: "Referral",
    },
  },
];

describe("dashboard lead filters", () => {
  it("combines inclusive date, owner, stage, source, and value filters", () => {
    expect(
      filterDashboardLeads(leads, {
        fromDate: "2026-12-01",
        toDate: "2026-12-01",
        owner: "Aarav Shah",
        status: "Qualified",
        source: "Website",
        minAmount: 120000,
        maxAmount: 120000,
      }).map((lead) => lead.id),
    ).toEqual(["LD-1"]);
  });
});
