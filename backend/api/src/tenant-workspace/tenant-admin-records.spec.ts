import { describe, expect, it } from "vitest";
import { activityModule, parseTenantActivityPage, parseTenantApiLogPage, parseTenantSignatures } from "./tenant-admin-records.js";

describe("tenant activity records", () => {
  it("classifies signature and user events as Admin", () => {
    expect(activityModule("Signature stamp uploaded", "Director")).toBe("Admin");
    expect(activityModule("Workspace user created", "mira@clinic.test")).toBe("Admin");
  });

  it("parses a paged activity payload", () => {
    expect(
      parseTenantActivityPage({
        events: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            occurredAt: "2026-12-29T04:00:00.000Z",
            actor: "Owner",
            action: "Workspace user created",
            target: "mira@clinic.test",
            detail: "Owner created Mira Patel.",
          },
        ],
        total: 1,
        limit: 25,
        offset: 0,
        actors: ["Owner"],
        actions: ["Workspace user created"],
      }),
    ).toMatchObject({
      total: 1,
      events: [{ module: "Admin", actor: "Owner" }],
    });
  });

  it("parses a paged API log payload", () => {
    expect(
      parseTenantApiLogPage({
        events: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            occurredAt: "2026-12-29T04:00:00.000Z",
            actor: "Owner",
            method: "POST",
            path: "/api/v1/tenant/leads",
            statusCode: 500,
            durationMs: 42,
          },
        ],
        total: 1,
        limit: 25,
        offset: 0,
        actors: ["Owner"],
        methods: ["POST"],
      }),
    ).toMatchObject({
      total: 1,
      events: [{ method: "POST", statusCode: 500 }],
    });
  });

  it("strips newlines from stored PNG signature previews", () => {
    expect(
      parseTenantSignatures({
        stamps: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            label: "Director",
            fileName: "stamp.png",
            isDefault: true,
            preview: "data:image/png;base64,iVBORw0KGgo\nAAA",
          },
        ],
      }),
    ).toEqual([
      {
        id: "33333333-3333-4333-8333-333333333333",
        label: "Director",
        fileName: "stamp.png",
        isDefault: true,
        preview: "data:image/png;base64,iVBORw0KGgoAAA",
      },
    ]);
  });
});
