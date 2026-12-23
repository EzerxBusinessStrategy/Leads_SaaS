import { describe, expect, it } from "vitest";
import {
  parsePlatformTicketDetail,
  parsePlatformTicketList,
  readTicketCreate,
  readTicketUpdate,
  ticketRpcMessage,
} from "./platform-tickets.js";

const ticket = {
  id: "TKT-000001",
  recordId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000271",
  company: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  subject: "Workspace invitation pending",
  description: "The invited administrator has not received the workspace email.",
  category: "Onboarding",
  status: "open",
  priority: "normal",
  requesterName: "QA Admin Retest",
  requesterEmail: "qa.clinic.1524@example.test",
  assignee: "Unassigned",
  createdAt: "2026-12-17T12:40:00.000Z",
  updatedAt: "2026-12-17T12:40:00.000Z",
  closedAt: null,
};

describe("platform support tickets", () => {
  it("accepts a create draft and rejects a missing company", () => {
    expect(
      readTicketCreate({
        tenantId: ticket.tenantId,
        subject: ticket.subject,
        description: ticket.description,
        category: ticket.category,
        priority: ticket.priority,
        requesterName: ticket.requesterName,
        requesterEmail: ticket.requesterEmail,
      }),
    ).toMatchObject({ tenantId: ticket.tenantId, subject: ticket.subject });
    expect(readTicketCreate({ subject: ticket.subject })).toBe("Select a company for this ticket.");
  });

  it("accepts a status or note update and rejects an empty change", () => {
    expect(readTicketUpdate({ status: "waiting" })).toEqual({ status: "waiting" });
    expect(readTicketUpdate({ note: "Waiting on the company administrator." })).toEqual({
      note: "Waiting on the company administrator.",
    });
    expect(readTicketUpdate({})).toBe("Change the status, assignee, priority, or add a note.");
  });

  it("parses a ticket list and a ticket history payload", () => {
    expect(parsePlatformTicketList([ticket])).toEqual([ticket]);
    expect(parsePlatformTicketList({ tickets: [ticket] })).toBeNull();
    expect(parsePlatformTicketList([{ id: "TKT-000001" }])).toBeNull();
    expect(
      parsePlatformTicketDetail({
        ...ticket,
        events: [
          {
            id: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f52",
            occurredAt: ticket.createdAt,
            actor: "Super Admin",
            action: "Ticket opened",
            detail: ticket.subject,
          },
        ],
      })?.events,
    ).toHaveLength(1);
    expect(parsePlatformTicketDetail({ ...ticket, events: [{ action: "Ticket opened" }] })).toBeNull();
  });

  it("maps ticket RPC failures without exposing SQL", () => {
    expect(ticketRpcMessage({ message: "ticket_not_found" }).status).toBe(404);
    expect(ticketRpcMessage({ message: "invalid_transition" }).message).toContain("status change");
    expect(ticketRpcMessage({ message: "column tenant_id does not exist" }).status).toBe(503);
  });
});
