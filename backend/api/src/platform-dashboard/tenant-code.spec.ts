import { describe, expect, it } from "vitest";
import { withTenantCodes } from "./tenant-code.js";

describe("tenant codes", () => {
  it("assigns the operator tenant ID from registration order", () => {
    const assigned = withTenantCodes([
      {
        id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
        createdAt: "2026-12-14T09:55:31.750Z",
      },
      {
        id: "fe597987-9620-45c3-ab96-4838d07c5635",
        createdAt: "2026-12-14T08:37:50.906Z",
      },
    ]);
    expect(assigned.find((row) => row.id.startsWith("fe59"))?.tenantCode).toBe("0000271");
    expect(assigned.find((row) => row.id.startsWith("ef6b"))?.tenantCode).toBe("0000272");
  });

  it("keeps a stored tenant ID and fills only missing codes", () => {
    expect(
      withTenantCodes([
        {
          id: "fe597987-9620-45c3-ab96-4838d07c5635",
          createdAt: "2026-12-14T08:37:50.906Z",
          tenantCode: "0000279",
        },
        {
          id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
          createdAt: "2026-12-14T09:55:31.750Z",
        },
      ]).map((row) => row.tenantCode),
    ).toEqual(["0000279", "0000271"]);
  });
});
