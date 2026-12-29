import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password-hash.js";
import { hashSessionToken } from "./session-token.js";
import { createTemporaryPassword } from "./temporary-password.js";
import { readTenantAdminLoginRecord, readTenantAdminSession } from "./tenant-session.js";

describe("tenant administrator access", () => {
  it("creates a temporary password of at least 12 characters", () => {
    const password = createTemporaryPassword();
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(password).toMatch(/^[A-Za-z0-9!@#$%]+$/);
  });

  it("accepts a stored tenant administrator session and rejects incomplete rows", () => {
    expect(
      readTenantAdminSession({
        tenantId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
        tenantName: "North Clinic",
        slug: "north-clinic",
        planName: "Growth",
        status: "active",
        adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
        adminName: "Ada North",
        adminEmail: "ada@north.example",
        mustChangePassword: true,
        role: "employee",
        featurePaths: ["/dashboard", "/leads"],
      }),
    ).toMatchObject({ mustChangePassword: true, role: "employee", featurePaths: ["/dashboard", "/leads"] });
    expect(readTenantAdminSession({ tenantId: "x" })).toBeNull();
  });

  it("hashes passwords and rejects a different secret", async () => {
    const stored = await hashPassword("Ezerx@2027");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(stored.includes("Ezerx@2027")).toBe(false);
    await expect(verifyPassword("Ezerx@2027", stored)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", stored)).resolves.toBe(false);
  });

  it("hashes session tokens without storing the raw token", () => {
    const token = "workspace-session-token";
    expect(hashSessionToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token)).not.toBe(token);
  });

  it("accepts a stored login record and rejects a missing hash field", () => {
    expect(
      readTenantAdminLoginRecord({
        adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
        tenantId: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
        passwordHash: "scrypt$16384$8$1$abc$def",
        status: "active",
        mustChangePassword: false,
        adminEmail: "tenant@ezerx.in",
      })?.adminEmail,
    ).toBe("tenant@ezerx.in");
    expect(readTenantAdminLoginRecord({ adminId: "x" })).toBeNull();
  });
});
