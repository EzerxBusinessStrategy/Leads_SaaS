import { describe, expect, it } from "vitest";
import {
  administratorDirectoryRow,
  administratorSummary,
  formatAdministratorStatus,
  parseAdministratorViewer,
  parsePlatformAdministratorDetail,
  parsePlatformAdministratorList,
} from "./administrator-directory";

const administrator = {
  id: "ADM-000001",
  recordId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
  name: "Priya Nair",
  email: "priya.nair@example.test",
  role: "Super Admin" as const,
  status: "active" as const,
  mfa: "Not enrolled" as const,
  mustChangePassword: false,
  lastLoginAt: "2026-12-17T13:40:00.000Z",
  invitedAt: "2026-12-01T08:00:00.000Z",
  activatedAt: "2026-12-01T08:05:00.000Z",
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-17T13:40:00.000Z",
};

describe("administrator directory", () => {
  it("maps live administrators into directory rows and summary counts", () => {
    expect(parsePlatformAdministratorList({ administrators: [administrator] })).toEqual([administrator]);
    expect(parsePlatformAdministratorList({ administrators: [{ id: "ADM-000001" }] })).toBeNull();
    expect(parsePlatformAdministratorDetail({ administrator })).toEqual(administrator);
    expect(administratorDirectoryRow(administrator)).toMatchObject({
      id: "ADM-000001",
      role: "Super Admin",
      status: "Active",
      mfa: "Not enrolled",
    });
    expect(
      administratorSummary([
        administrator,
        { ...administrator, id: "ADM-000002", status: "invited", mfa: "Enrolled" },
        { ...administrator, id: "ADM-000003", status: "suspended" },
      ]),
    ).toEqual({ active: 1, invited: 1, suspended: 1, mfa: 1 });
  });

  it("reads the signed-in operator permissions from the directory payload", () => {
    expect(formatAdministratorStatus("invited")).toBe("Invited");
    expect(
      parseAdministratorViewer({
        viewer: { id: "ADM-000001", role: "Auditor", canWrite: false, canManageAdministrators: false },
      }),
    ).toEqual({
      id: "ADM-000001",
      role: "Auditor",
      canWrite: false,
      canManageAdministrators: false,
    });
  });
});
