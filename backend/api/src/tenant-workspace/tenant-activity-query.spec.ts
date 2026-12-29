import { describe, expect, it } from "vitest";
import { pageActivityEvents } from "./tenant-activity-query.js";
import type { TenantActivityEvent } from "./tenant-admin-records.js";

const events: TenantActivityEvent[] = [
  {
    id: "1",
    occurredAt: "2026-12-29T10:00:00.000Z",
    actor: "Owner",
    action: "Workspace user created",
    target: "mira@clinic.test",
    detail: "Owner created Mira Patel.",
    module: "Admin",
  },
  {
    id: "2",
    occurredAt: "2026-12-28T10:00:00.000Z",
    actor: "Mira Patel",
    action: "Lead created",
    target: "LD-000001",
    detail: "Mira created a lead.",
    module: "Leads",
  },
  {
    id: "3",
    occurredAt: "2026-12-27T10:00:00.000Z",
    actor: "Owner",
    action: "Signature stamp uploaded",
    target: "Director",
    detail: "Owner uploaded signature Director.",
    module: "Admin",
  },
];

describe("activity log paging", () => {
  it("filters by module and search, then pages the matches", () => {
    const page = pageActivityEvents(events, {
      module: "Admin",
      search: "signature",
      limit: 1,
      offset: 0,
    });
    expect(page.total).toBe(1);
    expect(page.events).toEqual([events[2]]);
    expect(page.actors).toEqual(["Mira Patel", "Owner"]);
  });

  it("keeps events on the selected calendar day in the requested time zone", () => {
    const page = pageActivityEvents(events, {
      from: "2026-12-29",
      to: "2026-12-29",
      timezone: "UTC",
      limit: 25,
      offset: 0,
    });
    expect(page.events.map((event) => event.id)).toEqual(["1"]);
  });
});
