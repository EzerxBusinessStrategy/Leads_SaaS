import { describe, expect, it } from "vitest";
import {
  activeFilterChips,
  displayStatus,
  distanceError,
  eWaybillQuery,
  emptyEWaybillFilters,
  ewbNumberError,
  formatEwbNumber,
  hasActiveFilters,
  pincodeError,
  transportError,
} from "./e-waybill-filters";

describe("e-way bill filters", () => {
  it("builds a query with only the active filters and paging", () => {
    const query = eWaybillQuery(
      { ...emptyEWaybillFilters, search: "  KA01  ab ", status: "Expired", mode: "Road", from: "2026-12-01", to: "2026-12-31" },
      2,
      "Asia/Kolkata",
      10,
    );
    const params = new URLSearchParams(query);
    expect(params.get("search")).toBe("KA01 ab");
    expect(params.get("status")).toBe("Expired");
    expect(params.get("mode")).toBe("Road");
    expect(params.get("offset")).toBe("20");
    expect(params.get("limit")).toBe("10");
    expect(params.get("owner")).toBeNull();
  });

  it("does not send an inverted date range", () => {
    const params = new URLSearchParams(eWaybillQuery({ ...emptyEWaybillFilters, from: "2026-12-31", to: "2026-12-01" }, 0, ""));
    expect(params.get("from")).toBeNull();
    expect(params.get("to")).toBeNull();
  });

  it("describes and detects active filters", () => {
    expect(hasActiveFilters(emptyEWaybillFilters)).toBe(false);
    const filters = { ...emptyEWaybillFilters, owner: "a@b.test", mode: "Rail" as const };
    expect(hasActiveFilters(filters)).toBe(true);
    expect(activeFilterChips(filters, () => "Asha").map((chip) => chip.label)).toEqual(["Mode: Rail", "Owner: Asha"]);
  });

  it("derives the display status", () => {
    expect(displayStatus({ status: "Active", expired: false })).toBe("Active");
    expect(displayStatus({ status: "Active", expired: true })).toBe("Expired");
    expect(displayStatus({ status: "Cancelled", expired: true })).toBe("Cancelled");
  });

  it("validates form fields like the API", () => {
    expect(ewbNumberError("1234 5678 9012")).toBeNull();
    expect(ewbNumberError("123")).not.toBeNull();
    expect(formatEwbNumber("123456789012")).toBe("1234 5678 9012");
    expect(pincodeError("")).toBeNull();
    expect(pincodeError("012345")).not.toBeNull();
    expect(distanceError("350")).toBeNull();
    expect(distanceError("0")).not.toBeNull();
    expect(transportError({ vehicleNumber: "ka-01 ab 1234", transporterId: "", validUntil: "" })).toBeNull();
    expect(transportError({ vehicleNumber: "!", transporterId: "", validUntil: "" })).not.toBeNull();
    expect(transportError({ vehicleNumber: "", transporterId: "", validUntil: "2026-12-01", ewbDate: "2026-12-05" })).not.toBeNull();
  });
});