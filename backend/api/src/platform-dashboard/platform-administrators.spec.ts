import { describe, expect, it } from "vitest";
import {
  administratorRpcMessage,
  canManageAdministrators,
  canWritePlatform,
  parsePlatformAdministrator,
  parsePlatformAdministratorList,
  readAdministratorInvite,
  readAdministratorUpdate,
} from "./platform-administrators.js";

const administrator = {
  id: "ADM-000001",
  recordId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
  authUserId: "11111111-1111-4111-8111-111111111111",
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

describe("platform administrators", () => {
  it("accepts an invite and rejects a short password", () => {
    expect(
      readAdministratorInvite({
        name: administrator.name,
        email: administrator.email,
        role: "Auditor",
        temporaryPassword: "TemporaryPass1",
      }),
    ).toMatchObject({ email: administrator.email, role: "Auditor" });
    expect(
      readAdministratorInvite({
        name: administrator.name,
        email: administrator.email,
        role: "Auditor",
        temporaryPassword: "short",
      }),
    ).toBe("Enter a temporary password of at least 12 characters.");
  });

  it("accepts a role change and rejects an empty update", () => {
    expect(readAdministratorUpdate({ role: "Technical Administrator" })).toEqual({
      role: "Technical Administrator",
    });
    expect(readAdministratorUpdate({})).toBe("Change the administrator name, role, or status.");
  });

  it("maps write and administrator-management permissions from the stored role", () => {
    expect(canWritePlatform("Auditor")).toBe(false);
    expect(canWritePlatform("Technical Administrator")).toBe(true);
    expect(canManageAdministrators("Super Admin")).toBe(true);
    expect(canManageAdministrators("Technical Administrator")).toBe(false);
  });

  it("parses administrator payloads and maps RPC failures without exposing SQL", () => {
    expect(parsePlatformAdministratorList([administrator])).toEqual([administrator]);
    expect(parsePlatformAdministrator(administrator)?.id).toBe("ADM-000001");
    expect(parsePlatformAdministratorList([{ id: "ADM-000001" }])).toBeNull();
    expect(administratorRpcMessage({ message: "administrator_not_found" }).status).toBe(404);
    expect(administratorRpcMessage({ message: "last_super_admin" }).status).toBe(409);
    expect(administratorRpcMessage({ message: "column auth_user_id does not exist" }).status).toBe(503);
  });
});
