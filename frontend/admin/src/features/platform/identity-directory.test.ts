import { describe, expect, it } from "vitest";
import {
  identityDirectoryRow,
  identityMembershipLabel,
  identityStatusLabel,
  parsePlatformIdentityList,
} from "./identity-directory";

describe("identity directory", () => {
  it("parses platform identity lists into directory rows", () => {
    const identities = parsePlatformIdentityList({
      identities: [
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
      ],
    });

    expect(identities).toHaveLength(1);
    expect(identityDirectoryRow(identities[0]!)).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Clinic Admin",
      email: "admin@clinic.test",
      mobile: "+919876543210",
      identity: "33333333-3333-4333-8333-333333333333",
      status: "Must change password",
      companies: "1",
      membership: "Administrator",
      company: "QA Clinic",
      companyId: "22222222-2222-4222-8222-222222222222",
      tenant: "QA Clinic",
    });
    expect(identityStatusLabel("active")).toBe("Active");
    expect(identityMembershipLabel("administrator")).toBe("Administrator");
  });

  it("rejects malformed identity payloads", () => {
    expect(parsePlatformIdentityList({ identities: [{ id: "bad" }] })).toEqual([]);
    expect(parsePlatformIdentityList(null)).toEqual([]);
  });
});
