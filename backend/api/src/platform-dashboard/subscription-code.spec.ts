import { describe, expect, it } from "vitest";
import {
  formatSubscriptionCode,
  readSubscriptionCode,
  withSubscriptionCodes,
} from "./subscription-code.js";

describe("subscription codes", () => {
  it("formats and reads professional subscription IDs", () => {
    expect(formatSubscriptionCode(1)).toBe("SUB-000001");
    expect(formatSubscriptionCode(12)).toBe("SUB-000012");
    expect(readSubscriptionCode("sub-000002")).toBe("SUB-000002");
    expect(readSubscriptionCode("0000271")).toBe("");
    expect(readSubscriptionCode("ef6bb205-5864-4cce-b33b-edbfcd88ddb3")).toBe("");
  });

  it("assigns stable codes by registration order and keeps stored codes", () => {
    const assigned = withSubscriptionCodes([
      {
        id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
        createdAt: "2026-12-14T09:55:31.750Z",
      },
      {
        id: "fe597987-9620-45c3-ab96-4838d07c5635",
        createdAt: "2026-12-14T08:37:50.906Z",
      },
    ]);
    expect(assigned.find((row) => row.id.startsWith("fe59"))?.subscriptionCode).toBe("SUB-000001");
    expect(assigned.find((row) => row.id.startsWith("ef6b"))?.subscriptionCode).toBe("SUB-000002");
    expect(
      withSubscriptionCodes([
        {
          id: "fe597987-9620-45c3-ab96-4838d07c5635",
          createdAt: "2026-12-14T08:37:50.906Z",
          subscriptionCode: "SUB-000009",
        },
        {
          id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
          createdAt: "2026-12-14T09:55:31.750Z",
        },
      ]).map((row) => row.subscriptionCode),
    ).toEqual(["SUB-000009", "SUB-000001"]);
  });
});
