import { describe, expect, it } from "vitest";
import { parsePublicComplaint, parseTenantComplaintDetail, parseTenantComplaintList } from "./complaint-records.js";

describe("complaint records", () => {
  it("parses a tenant complaint list and detail", () => {
    const row = {
      id: "CMP-000001",
      subject: "Delayed delivery",
      description: "The scanner has not arrived.",
      category: "Delivery",
      status: "open",
      complainantName: "Asha Nair",
      complainantEmail: "asha@lead.test",
      complainantPhone: "",
      leadCode: "LD-000002",
      leadName: "Asha Nair",
      assignee: "Unassigned",
      resolutionNote: "",
      createdAt: "2026-12-29T00:00:00Z",
      updatedAt: "2026-12-29T00:00:00Z",
    };
    expect(parseTenantComplaintList([row])).toHaveLength(1);
    expect(
      parseTenantComplaintDetail({
        ...row,
        events: [
          {
            id: "evt-1",
            occurredAt: "2026-12-29T00:00:00Z",
            actor: "Asha Nair",
            action: "Complaint submitted",
            detail: "Delayed delivery",
            visibility: "public",
          },
        ],
      }),
    ).toMatchObject({ id: "CMP-000001", leadCode: "LD-000002" });
  });

  it("drops internal events from the public complaint view", () => {
    expect(
      parsePublicComplaint({
        id: "CMP-000001",
        leadCode: "LD-000002",
        subject: "Delayed delivery",
        category: "Delivery",
        status: "in_progress",
        resolutionNote: "",
        createdAt: "2026-12-29T00:00:00Z",
        updatedAt: "2026-12-29T00:00:00Z",
        events: [
          {
            id: "evt-1",
            occurredAt: "2026-12-29T00:00:00Z",
            actor: "Asha Nair",
            action: "Complaint submitted",
            detail: "Delayed delivery",
            visibility: "public",
          },
          {
            id: "evt-2",
            occurredAt: "2026-12-29T01:00:00Z",
            actor: "Company admin",
            action: "Internal note",
            detail: "Called warehouse",
            visibility: "internal",
          },
        ],
      }),
    ).toBeNull();
  });
});
