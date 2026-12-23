import { describe, expect, it } from "vitest";
import {
  announcementDirectoryRow,
  announcementSummary,
  formatAnnouncementAudience,
  istLocalToIso,
  parsePlatformAnnouncementDetail,
  parsePlatformAnnouncementList,
} from "./announcement-directory";

const announcement = {
  id: "ANN-000001",
  recordId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
  title: "Scheduled platform maintenance",
  body: "The platform will be unavailable for a short maintenance window.",
  kind: "Maintenance" as const,
  audience: "all_companies" as const,
  tenantId: null,
  tenantCode: null,
  company: null,
  planName: null,
  status: "draft" as const,
  scheduledAt: null,
  publishedAt: null,
  author: "Super Admin",
  createdAt: "2026-12-17T13:40:00.000Z",
  updatedAt: "2026-12-17T13:40:00.000Z",
};

describe("announcement directory", () => {
  it("maps live announcements into directory rows and summary counts", () => {
    expect(parsePlatformAnnouncementList({ announcements: [announcement] })).toEqual([announcement]);
    expect(parsePlatformAnnouncementList({ announcements: [{ id: "ANN-000001" }] })).toBeNull();
    expect(parsePlatformAnnouncementDetail({ announcement })).toEqual(announcement);
    expect(announcementDirectoryRow(announcement)).toMatchObject({
      id: "ANN-000001",
      type: "Maintenance",
      audience: "All companies",
      status: "Draft",
      scheduled: "—",
    });
    expect(
      announcementSummary([
        announcement,
        { ...announcement, id: "ANN-000002", status: "published" },
        { ...announcement, id: "ANN-000003", status: "scheduled" },
      ]),
    ).toEqual({ draft: 1, scheduled: 1, published: 1, archived: 0 });
  });

  it("formats company and plan audiences and converts IST schedule values", () => {
    expect(
      formatAnnouncementAudience({
        ...announcement,
        audience: "company",
        company: "QA Clinic 1524",
      }),
    ).toBe("QA Clinic 1524");
    expect(formatAnnouncementAudience({ ...announcement, audience: "plan", planName: "Growth" })).toBe(
      "Growth plan",
    );
    expect(istLocalToIso("2026-12-18T09:00")).toBe("2026-12-18T03:30:00.000Z");
  });
});
