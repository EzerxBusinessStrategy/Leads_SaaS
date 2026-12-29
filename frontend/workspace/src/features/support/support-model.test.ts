import { describe, expect, it } from "vitest";
import {
  filterSupportTickets,
  supportCounts,
  supportPriorityLabel,
  supportStatusLabel,
} from "./support-model";

const tickets = [
  {
    id: "TKT-000004",
    subject: "Workspace cannot save invoice",
    category: "Technical",
    status: "open",
    priority: "normal",
    assignee: "Unassigned",
    updatedAt: "2026-12-29T10:00:00.000Z",
  },
  {
    id: "TKT-000005",
    subject: "Need billing help",
    category: "Billing",
    status: "waiting",
    priority: "high",
    assignee: "Platform",
    updatedAt: "2026-12-29T11:00:00.000Z",
  },
];

describe("help center ticket model", () => {
  it("labels live ticket states and counts the queue", () => {
    expect(supportStatusLabel("open")).toBe("Open");
    expect(supportPriorityLabel("high")).toBe("High");
    expect(supportCounts(tickets)).toEqual({
      all: 2,
      open: 1,
      waiting: 1,
      resolved: 0,
      closed: 0,
    });
  });

  it("filters tickets by search, status, and priority", () => {
    expect(filterSupportTickets(tickets, { search: "invoice", status: "all", priority: "all" })).toHaveLength(1);
    expect(filterSupportTickets(tickets, { search: "", status: "waiting", priority: "all" })[0]?.id).toBe(
      "TKT-000005",
    );
    expect(filterSupportTickets(tickets, { search: "", status: "all", priority: "high" })).toHaveLength(1);
    expect(filterSupportTickets(tickets, { search: "", status: "all", priority: "all", category: "Billing" })).toHaveLength(
      1,
    );
  });
});
