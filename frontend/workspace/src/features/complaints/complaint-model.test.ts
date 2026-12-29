import { describe, expect, it } from "vitest";
import {
  complaintAssignees,
  complaintCounts,
  complaintLeadLabel,
  complaintStatusLabel,
  filterComplaints,
  sortComplaintsNewest,
} from "./complaint-model";

const complaints = [
  {
    id: "CMP-000001",
    subject: "Delayed delivery",
    category: "Delivery",
    status: "open",
    complainantName: "Asha Nair",
    complainantEmail: "asha@lead.test",
    leadCode: "LD-000002",
    leadName: "Asha Nair",
    assignee: "Unassigned",
    updatedAt: "2026-12-29T00:00:00Z",
  },
  {
    id: "CMP-000002",
    subject: "Invoice question",
    category: "Billing",
    status: "resolved",
    complainantName: "Ravi Shah",
    complainantEmail: "ravi@lead.test",
    leadCode: null,
    leadName: null,
    assignee: "Ada North",
    updatedAt: "2026-12-29T01:00:00Z",
  },
];

describe("complaint model", () => {
  it("labels statuses and unmatched complainants", () => {
    expect(complaintStatusLabel("waiting")).toBe("Waiting on lead");
    expect(complaintLeadLabel(complaints[1]!)).toBe("Ravi Shah");
  });

  it("filters by search, status, and category and counts the queue", () => {
    expect(filterComplaints(complaints, { search: "invoice", status: "all", category: "all" })).toHaveLength(1);
    expect(filterComplaints(complaints, { search: "", status: "open", category: "Delivery" })).toHaveLength(1);
    expect(filterComplaints(complaints, { search: "", status: "all", category: "all", assignee: "unassigned" })).toHaveLength(
      1,
    );
    expect(
      filterComplaints(complaints, {
        search: "",
        status: "all",
        category: "all",
        assignee: "mine",
        currentUserName: "Ada North",
      }),
    ).toHaveLength(1);
    expect(complaintCounts(complaints)).toMatchObject({ all: 2, open: 1, resolved: 1 });
    expect(complaintAssignees(complaints)).toEqual(["Ada North", "Unassigned"]);
    expect(sortComplaintsNewest(complaints).map((complaint) => complaint.id)).toEqual(["CMP-000002", "CMP-000001"]);
  });
});
