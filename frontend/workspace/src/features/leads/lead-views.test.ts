import { describe, expect, it } from "vitest";
import type { DemoRecord, LeadDetails } from "../workspace/mock-data";
import {
  createdWithinPreset,
  groupFollowUps,
  leadOriginChoices,
  leadStatusOptions,
  pipelineColumns,
} from "./lead-views";

function lead(overrides: Partial<DemoRecord> & { id: string }): DemoRecord {
  return {
    name: overrides.id,
    detail: "",
    status: "Pending",
    owner: "Owner",
    amount: 0,
    updated: "",
    kind: "Lead",
    ...overrides,
  };
}

describe("lead views", () => {
  it("keeps canonical stages first and appends stored custom statuses", () => {
    const options = leadStatusOptions([lead({ id: "LD-1", status: "Rejected" })]);
    expect(options.slice(0, 3)).toEqual(["Pending", "Contacted", "Qualified"]);
    expect(options.at(-1)).toBe("Rejected");
    const details: LeadDetails = {
      firstName: "A",
      lastName: "B",
      email: "",
      phone: "",
      purpose: "",
      requestFor: "",
      organization: "",
      address: "",
      createdAt: "2026-12-21T00:00:00.000Z",
      whatsappStatus: "Not sent",
      countryIso: "IN",
      origin: "Trade show",
      leadDirection: "Inbound",
    };
    expect(leadOriginChoices([lead({ id: "LD-1", leadDetails: details })])).toContain("Trade show");
  });

  it("filters created dates by the local calendar", () => {
    const now = new Date(2026, 11, 21, 15, 0, 0);
    expect(createdWithinPreset(new Date(2026, 11, 21, 1, 0).toISOString(), "Today", now)).toBe(true);
    expect(createdWithinPreset(new Date(2026, 11, 20, 23, 0).toISOString(), "Today", now)).toBe(false);
    expect(createdWithinPreset(new Date(2026, 11, 15, 0, 30).toISOString(), "Last 7 days", now)).toBe(true);
    expect(createdWithinPreset(new Date(2026, 11, 14, 23, 0).toISOString(), "Last 7 days", now)).toBe(false);
    expect(createdWithinPreset(undefined, "Last 30 days", now)).toBe(false);
    expect(createdWithinPreset(undefined, "All time", now)).toBe(true);
  });

  it("groups follow-ups into overdue, today and upcoming", () => {
    const groups = groupFollowUps(
      [
        lead({ id: "LD-3", followUp: { action: "Email", date: "2026-12-25" } }),
        lead({ id: "LD-1", followUp: { action: "Call", date: "2026-12-20" } }),
        lead({ id: "LD-2", followUp: { action: "Visit", date: "2026-12-21" } }),
        lead({ id: "LD-4" }),
      ],
      "2026-12-21",
    );
    expect(groups.overdue.map((item) => item.id)).toEqual(["LD-1"]);
    expect(groups.today.map((item) => item.id)).toEqual(["LD-2"]);
    expect(groups.upcoming.map((item) => item.id)).toEqual(["LD-3"]);
  });

  it("sums pipeline values exactly per stage", () => {
    const columns = pipelineColumns(
      [
        lead({ id: "LD-1", status: "Qualified", amount: 0.1 }),
        lead({ id: "LD-2", status: "Qualified", amount: 0.2 }),
        lead({ id: "LD-3", status: "Pending", amount: 5 }),
      ],
      ["Pending", "Qualified"],
    );
    expect(columns.map((column) => [column.stage, column.rows.length, column.value])).toEqual([
      ["Pending", 1, 5],
      ["Qualified", 2, 0.3],
    ]);
  });
});
