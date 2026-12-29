import { describe, expect, it } from "vitest";
import { readActivityLogFilters, readApiLogFilters, readEmployeeCreate, readSignatureCreate } from "./tenant-admin-input.js";

const companyPaths = ["/dashboard", "/leads", "/customers/accounts", "/settings/profile", "/support", "/complaints", "/admin/users"];

describe("tenant admin input", () => {
  it("accepts an employee with a password and company pages", () => {
    expect(
      readEmployeeCreate(
        {
          name: "Mira Patel",
          email: "Mira@Clinic.test",
          password: "correct-horse-battery",
          featurePaths: ["/leads"],
        },
        companyPaths,
      ),
    ).toMatchObject({
      name: "Mira Patel",
      email: "mira@clinic.test",
      featurePaths: expect.arrayContaining(["/dashboard", "/leads", "/settings/profile", "/support", "/complaints"]),
    });
  });

  it("rejects a short password and an administration page", () => {
    expect(
      readEmployeeCreate(
        { name: "Mira", email: "mira@clinic.test", password: "short", featurePaths: ["/leads"] },
        companyPaths,
      ),
    ).toMatch(/12 characters/);
    expect(
      readEmployeeCreate(
        {
          name: "Mira",
          email: "mira@clinic.test",
          password: "correct-horse-battery",
          featurePaths: ["/admin/users"],
        },
        companyPaths,
      ),
    ).toMatch(/administration/);
  });

  it("accepts a PNG stamp and rejects a non-PNG payload", () => {
    const png = Buffer.from("89504e470d0a1a0a00000000", "hex").toString("base64");
    expect(readSignatureCreate({ label: "Director", fileName: "stamp.png", pngBase64: png })).toMatchObject({
      label: "Director",
      fileName: "stamp.png",
    });
    expect(readSignatureCreate({ label: "Director", fileName: "stamp.jpg", pngBase64: png })).toMatch(/PNG/);
    expect(
      readSignatureCreate({
        label: "Director",
        fileName: "stamp.png",
        pngBase64: `data:image/png;base64,${png.slice(0, 8)}\n${png.slice(8)}`,
      }),
    ).toMatchObject({ pngBase64: png });
  });

  it("accepts log filters and rejects an inverted date range", () => {
    expect(
      readActivityLogFilters({
        q: " signature ",
        module: "Admin",
        from: "2026-12-01",
        to: "2026-12-29",
        limit: "25",
        offset: "0",
      }),
    ).toMatchObject({ search: "signature", module: "Admin", limit: 25, offset: 0 });
    expect(readActivityLogFilters({ from: "2026-12-29", to: "2026-12-01" })).toMatch(/start date/);
    expect(readActivityLogFilters({ module: "Billing" })).toMatch(/module/);
  });

  it("accepts API log filters and rejects an unknown status", () => {
    expect(readApiLogFilters({ q: " leads ", method: "get", status: "error", limit: "25", offset: "0" })).toMatchObject({
      search: "leads",
      method: "GET",
      status: "error",
      limit: 25,
    });
    expect(readApiLogFilters({ status: "broken" })).toMatch(/status/);
  });
});
