import { describe, expect, it } from "vitest";
import {
  buildIdentityRecords,
  deriveIdentityStatus,
  identityMembershipLabel,
  identityStatusLabel,
  parseIdentityRecords,
} from "./tenant-identities.js";

describe("tenant identities", () => {
  it("builds directory records from tenant administrators and auth snapshots", () => {
    const records = buildIdentityRecords(
      [
        {
          id: "11111111-1111-4111-8111-111111111111",
          tenantId: "22222222-2222-4222-8222-222222222222",
          name: "Clinic Admin",
          email: "admin@clinic.test",
          authUserId: "33333333-3333-4333-8333-333333333333",
          mustChangePassword: true,
          createdAt: "2026-12-01T10:00:00.000Z",
        },
      ],
      [
        {
          id: "22222222-2222-4222-8222-222222222222",
          name: "QA Clinic",
          slug: "qa-clinic",
        },
      ],
      [
        {
          id: "33333333-3333-4333-8333-333333333333",
          lastSignInAt: "2026-12-10T08:30:00.000Z",
          bannedUntil: null,
          deletedAt: null,
          phone: "+919876543210",
        },
      ],
    );

    expect(records).toEqual([
      {
        id: "11111111-1111-4111-8111-111111111111",
        authUserId: "33333333-3333-4333-8333-333333333333",
        name: "Clinic Admin",
        email: "admin@clinic.test",
        mobile: "+919876543210",
        status: "must_change_password",
        membershipCount: 1,
        membershipRole: "administrator",
        companyId: "22222222-2222-4222-8222-222222222222",
        companyName: "QA Clinic",
        companySlug: "qa-clinic",
        lastSignInAt: "2026-12-10T08:30:00.000Z",
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    ]);
    expect(identityStatusLabel(records[0]!.status)).toBe("Must change password");
    expect(identityMembershipLabel(records[0]!.membershipRole)).toBe("Administrator");
  });

  it("marks missing, banned, and deleted auth users with accurate statuses", () => {
    expect(
      deriveIdentityStatus({ authUserId: null, mustChangePassword: true }, null),
    ).toBe("unlinked");
    expect(
      deriveIdentityStatus(
        { authUserId: "33333333-3333-4333-8333-333333333333", mustChangePassword: false },
        {
          id: "33333333-3333-4333-8333-333333333333",
          lastSignInAt: null,
          bannedUntil: "2099-01-01T00:00:00.000Z",
          deletedAt: null,
          phone: null,
        },
      ),
    ).toBe("banned");
    expect(
      deriveIdentityStatus(
        { authUserId: "33333333-3333-4333-8333-333333333333", mustChangePassword: false },
        {
          id: "33333333-3333-4333-8333-333333333333",
          lastSignInAt: null,
          bannedUntil: null,
          deletedAt: "2026-01-01T00:00:00.000Z",
          phone: null,
        },
      ),
    ).toBe("disabled");
  });

  it("parses identity list payloads and rejects malformed rows", () => {
    expect(
      parseIdentityRecords([
        {
          id: "11111111-1111-4111-8111-111111111111",
          authUserId: "33333333-3333-4333-8333-333333333333",
          name: "Clinic Admin",
          email: "admin@clinic.test",
          mobile: "+919876543210",
          status: "active",
          membershipCount: 1,
          membershipRole: "administrator",
          companyId: "22222222-2222-4222-8222-222222222222",
          companyName: "QA Clinic",
          companySlug: "qa-clinic",
          lastSignInAt: null,
          createdAt: "2026-12-01T10:00:00.000Z",
        },
        { id: "bad" },
      ]),
    ).toHaveLength(1);
  });
});
