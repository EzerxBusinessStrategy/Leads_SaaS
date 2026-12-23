import { describe, expect, it } from "vitest";
import {
  parsePlatformTicketDetail,
  parsePlatformTicketList,
  ticketDirectoryRow,
  ticketSummary,
} from "./ticket-directory";

const ticket = {
  id: "TKT-000001",
  recordId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000271",
  company: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  subject: "Workspace invitation pending",
  description: "The invited administrator has not received the workspace email.",
  category: "Onboarding" as const,
  status: "open" as const,
  priority: "normal" as const,
  requesterName: "QA Admin Retest",
  requesterEmail: "qa.clinic.1524@example.test",
  assignee: "Unassigned",
  createdAt: "2026-12-17T12:40:00.000Z",
  updatedAt: "2026-12-17T12:40:00.000Z",
  closedAt: null,
};

describe("support ticket directory", () => {
  it("maps live tickets into directory rows and summary counts", () => {
    expect(parsePlatformTicketList({ tickets: [ticket] })).toEqual([ticket]);
    expect(parsePlatformTicketList({ tickets: [{ id: "TKT-000001" }] })).toBeNull();
    expect(ticketDirectoryRow(ticket)).toMatchObject({
      id: "TKT-000001",
      company: "QA Clinic 1524",
      status: "Open",
      assignee: "Unassigned",
      closed: "—",
    });
    expect(ticketSummary([ticket, { ...ticket, id: "TKT-000002", status: "waiting" }])).toEqual({
      open: 1,
      waiting: 1,
      unassigned: 2,
      resolved: 0,
    });
  });

  it("accepts a ticket history payload and rejects incomplete events", () => {
    expect(
      parsePlatformTicketDetail({
        ticket: {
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
        },
      })?.events,
    ).toHaveLength(1);
    expect(parsePlatformTicketDetail({ ticket: { ...ticket, events: [{ action: "Ticket opened" }] } })).toBeNull();
  });
});
