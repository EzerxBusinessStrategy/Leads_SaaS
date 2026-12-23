import { describe, expect, it } from "vitest";
import {
  announcementRpcMessage,
  parsePlatformAnnouncement,
  parsePlatformAnnouncementList,
  readAnnouncementCreate,
  readAnnouncementUpdate,
} from "./platform-announcements.js";

const announcement = {
  id: "ANN-000001",
  recordId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
  title: "Scheduled platform maintenance",
  body: "The platform will be unavailable for a short maintenance window.",
  kind: "Maintenance",
  audience: "all_companies",
  tenantId: null,
  tenantCode: null,
  company: null,
  planName: null,
  status: "draft",
  scheduledAt: null,
  publishedAt: null,
  author: "Super Admin",
  createdAt: "2026-12-17T13:40:00.000Z",
  updatedAt: "2026-12-17T13:40:00.000Z",
};

describe("platform announcements", () => {
  it("accepts a draft and rejects a missing title", () => {
    expect(
      readAnnouncementCreate({
        title: announcement.title,
        body: announcement.body,
        kind: announcement.kind,
        audience: announcement.audience,
      }),
    ).toMatchObject({ title: announcement.title, status: "draft" });
    expect(readAnnouncementCreate({ body: announcement.body })).toBe("Enter an announcement title.");
  });

  it("requires a company, plan, or future schedule when those options are selected", () => {
    expect(
      readAnnouncementCreate({
        title: announcement.title,
        body: announcement.body,
        kind: "Billing",
        audience: "company",
      }),
    ).toBe("Select a company for this announcement.");
    expect(
      readAnnouncementCreate({
        title: announcement.title,
        body: announcement.body,
        kind: "Product update",
        audience: "plan",
      }),
    ).toBe("Select a plan for this announcement.");
    expect(
      readAnnouncementCreate({
        title: announcement.title,
        body: announcement.body,
        kind: "Maintenance",
        audience: "all_companies",
        status: "scheduled",
      }),
    ).toBe("Choose a future schedule time.");
  });

  it("accepts a publish update and rejects an empty change", () => {
    expect(readAnnouncementUpdate({ status: "published" })).toEqual({ status: "published" });
    expect(readAnnouncementUpdate({})).toBe("Change the announcement, audience, schedule, or state.");
  });

  it("parses announcement payloads and maps RPC failures without exposing SQL", () => {
    expect(parsePlatformAnnouncementList([announcement])).toEqual([announcement]);
    expect(parsePlatformAnnouncement(announcement)?.id).toBe("ANN-000001");
    expect(parsePlatformAnnouncementList([{ id: "ANN-000001" }])).toBeNull();
    expect(announcementRpcMessage({ message: "announcement_not_found" }).status).toBe(404);
    expect(announcementRpcMessage({ message: "column tenant_id does not exist" }).status).toBe(503);
  });
});
