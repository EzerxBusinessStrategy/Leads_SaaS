import { describe, expect, it } from "vitest";
import { auditDirectoryRow, parsePlatformAuditDirectoryList } from "./audit-directory";

const event = {
  id: "EVT-000009",
  recordId: "f1e9f3fb-ca9d-426c-9175-77f8576b6255",
  occurredAt: "2026-12-17T13:40:33.494Z",
  actor: "Super Admin",
  action: "Support ticket updated",
  target: "TKT-000001",
  detail: "The support ticket was updated.",
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000272",
  company: "QA Clinic 1524",
};

describe("audit directory", () => {
  it("maps live audit events into directory rows and rejects malformed payloads", () => {
    expect(parsePlatformAuditDirectoryList({ events: [event] })).toEqual([event]);
    expect(parsePlatformAuditDirectoryList({ events: [{ action: "Plan detail viewed" }] })).toBeNull();
    expect(auditDirectoryRow(event)).toMatchObject({
      id: "EVT-000009",
      actor: "Super Admin",
      action: "Support ticket updated",
      company: "QA Clinic 1524",
      tenant: "0000272",
      target: "TKT-000001",
      details: "The support ticket was updated.",
      occurredAt: event.occurredAt,
    });
    expect(auditDirectoryRow(event).timestamp).toContain("2026");
  });

  it("keeps platform-scoped events without a company record", () => {
    expect(
      auditDirectoryRow({
        ...event,
        tenantId: null,
        tenantCode: null,
        company: "Platform",
      }),
    ).toMatchObject({ company: "Platform", tenant: "", companyId: "" });
  });
});
