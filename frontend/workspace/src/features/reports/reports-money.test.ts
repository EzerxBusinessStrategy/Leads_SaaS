import { describe, expect, it } from "vitest";
import { amountMinor, formatMinorMoney, recordAmountMinor, sumMinor } from "./reports-money";
import { productTotals, readLineItems } from "./reports-items";

describe("report money", () => {
  it("sums decimal strings without floating point drift", () => {
    expect(amountMinor("10.10") + amountMinor("0.20")).toBe(1030n);
    expect(formatMinorMoney(1030n, "INR")).toContain("10.30");
  });

  it("prefers stored document totals over converted numbers", () => {
    expect(
      recordAmountMinor({
        id: "INV-000001",
        name: "Rao Clinic",
        detail: "",
        status: "Issued",
        owner: "Owner",
        amount: 1180,
        updated: "",
        kind: "Tax invoice",
        amountText: "1180.50",
      }),
    ).toBe(118050n);
    expect(
      sumMinor([
        {
          id: "QT-000001",
          name: "Rao Clinic",
          detail: "",
          status: "Draft",
          owner: "Owner",
          amount: 0,
          updated: "",
          kind: "Quotation",
          quotation: { date: "2026-12-22", expiry: "", currency: "INR", documentType: "Domestic", total: "99.99", email: "" },
        },
      ]),
    ).toBe(9999n);
  });
});

describe("report line items", () => {
  it("groups named quotation items and totals them by product", () => {
    const details = [
      {
        section: "Items",
        fields: [
          { label: "Item 1: Item name", value: "Scan" },
          { label: "Item 1: Quantity", value: "2" },
          { label: "Item 1: Amount", value: "200.00" },
          { label: "Item 2: Item name", value: "Scan" },
          { label: "Item 2: Amount", value: "50.50" },
        ],
      },
    ];
    expect(readLineItems(details)).toEqual([
      { name: "Scan", quantity: "2", amount: "200.00" },
      { name: "Scan", quantity: "", amount: "50.50" },
    ]);
    expect(productTotals([details])[0]).toMatchObject({ name: "Scan", documents: 1, amount: 25050n });
  });
});
