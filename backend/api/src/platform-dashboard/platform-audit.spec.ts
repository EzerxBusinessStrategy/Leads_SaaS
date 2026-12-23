import { describe, expect, it } from "vitest";
import { parsePlatformAuditDirectory, sanitizeAuditDetail } from "./platform-audit.js";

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

describe("platform audit directory", () => {
  it("accepts a recorded event list and rejects a malformed payload", () => {
    expect(
      parsePlatformAuditDirectory({
        limit: 2000,
        total: 1,
        events: [event],
      })?.events,
    ).toEqual([event]);
    expect(parsePlatformAuditDirectory({ events: [event] })).toBeNull();
    expect(
      parsePlatformAuditDirectory({
        limit: 2000,
        total: 1,
        events: [{ action: "Plan detail viewed" }],
      }),
    ).toBeNull();
  });

  it("accepts a platform-scoped event and redacts credential-looking detail text", () => {
    const parsed = parsePlatformAuditDirectory({
      limit: 2000,
      total: 1,
      events: [
        {
          ...event,
          id: "EVT-000010",
          tenantId: null,
          tenantCode: null,
          company: "Platform",
          action: "Invoice template saved",
          target: "invoice-template",
          detail: "password=super-secret layout saved",
        },
      ],
    });
    expect(parsed?.events[0]?.company).toBe("Platform");
    expect(parsed?.events[0]?.detail).toBe("password [redacted] layout saved");
    expect(sanitizeAuditDetail("token: abc123 kept")).toBe("token [redacted] kept");
  });
});
