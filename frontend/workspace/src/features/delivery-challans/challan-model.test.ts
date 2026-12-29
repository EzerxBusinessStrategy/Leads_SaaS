import { describe, expect, it } from "vitest";
import type { ChallanPrefill } from "./challan-api";
import {
  draftFromPrefill,
  fromMilli,
  isFullyDispatched,
  listQuery,
  toCreateValues,
  toMilli,
  validateDraft,
} from "./challan-model";

const defaults = { today: "2026-12-22", companyName: "Acme Dental", stampId: "stamp-1" };

function prefill(overrides: Partial<ChallanPrefill> = {}): ChallanPrefill {
  return {
    invoice: { code: "INV-000001", date: "2026-12-20", dueDate: null, status: "Issued", customerName: "Rao Clinic", total: "1180.00", currency: "INR" },
    lead: { code: "LD-000001", name: "Asha Rao", organization: "Rao Clinic", email: "asha@rao.test", phone: "9999999999", address: "1 MG Road" },
    details: {
      billingAddress: "",
      shippingAddress: "",
      contactPerson: "",
      contactMobile: "",
      orderNumber: "PO-7",
      orderDate: "2026-12-18",
      dispatchedThrough: "",
      destination: "",
      trackingNumber: "",
      deviceSerial: "",
      warrantyTill: "1 year",
      senderName: "",
      senderAddress: "Plot 4",
      senderPhone: "8888888888",
      signatoryName: "Owner",
      signatoryTitle: "Director",
    },
    lines: [
      { line: 1, name: "Dental chair", description: "Hydraulic", hsnCode: "9018", unit: "Nos", quantity: "4", quantityText: "4 Nos", dispatched: "1", remaining: "3" },
      { line: 2, name: "Installation", description: "", hsnCode: "", unit: "", quantity: null, quantityText: "As agreed", dispatched: "0", remaining: null },
      { line: 3, name: "Lamp", description: "", hsnCode: "", unit: "Nos", quantity: "1", quantityText: "1", dispatched: "1", remaining: "0" },
    ],
    challans: [],
    ...overrides,
  };
}

describe("challan quantities", () => {
  it("converts to exact thousandths and back", () => {
    expect(toMilli("2.5")).toBe(2500);
    expect(toMilli("0.001")).toBe(1);
    expect(toMilli("1.2345")).toBeNull();
    expect(toMilli("-1")).toBeNull();
    expect(toMilli("abc")).toBeNull();
    expect(fromMilli(2500)).toBe("2.5");
    expect(fromMilli(3000)).toBe("3");
    expect(fromMilli(1)).toBe("0.001");
  });
});

describe("draftFromPrefill", () => {
  it("fills addresses, contact, references and items from the invoice and lead", () => {
    const draft = draftFromPrefill(prefill(), defaults);
    expect(draft).toMatchObject({
      challanDate: "2026-12-22",
      billingAddress: "1 MG Road",
      shippingAddress: "1 MG Road",
      contactPerson: "Asha Rao",
      contactMobile: "9999999999",
      senderName: "Acme Dental",
      senderAddress: "Plot 4",
      signatoryName: "Owner",
      signatureStamp: "stamp-1",
    });
    expect(draft.items).toHaveLength(2);
    expect(draft.items[0]).toMatchObject({
      invoiceLine: 1,
      quantity: "3",
      remaining: "3",
      name: "Dental chair — Hydraulic",
      orderMemoNumber: "PO-7",
      date: "2026-12-18",
      warrantyPeriod: "1 year",
      hsnCode: "9018",
    });
    expect(draft.items[1]).toMatchObject({ invoiceLine: 2, quantity: "", remaining: null });
  });

  it("prefers the invoice's own addresses and contact", () => {
    const draft = draftFromPrefill(
      prefill({ details: { ...prefill().details, billingAddress: "B", shippingAddress: "S", contactPerson: "C", contactMobile: "M", senderName: "Acme Ltd" } }),
      defaults,
    );
    expect(draft).toMatchObject({ billingAddress: "B", shippingAddress: "S", contactPerson: "C", contactMobile: "M", senderName: "Acme Ltd" });
  });

  it("starts with one blank row carrying order references when the invoice has no readable items", () => {
    const draft = draftFromPrefill(prefill({ lines: [] }), defaults);
    expect(draft.items).toEqual([expect.objectContaining({ invoiceLine: null, orderMemoNumber: "PO-7", name: "" })]);
  });

  it("leaves no rows when every line is dispatched", () => {
    const done = prefill({ lines: [{ ...prefill().lines[2]!, line: 1 }] });
    expect(isFullyDispatched(done)).toBe(true);
    expect(draftFromPrefill(done, defaults).items).toEqual([]);
    expect(isFullyDispatched(prefill())).toBe(false);
  });
});

describe("validateDraft", () => {
  const source = prefill();
  const base = () => draftFromPrefill(source, defaults);

  it("accepts the prefilled draft once the unreadable quantity is entered", () => {
    const draft = base();
    expect(validateDraft(draft, source)).toMatch(/quantity/);
    draft.items[1]!.quantity = "1";
    expect(validateDraft(draft, source)).toBeNull();
  });

  it("requires an invoice, a date, rows, names and positive quantities", () => {
    const draft = base();
    draft.items[1]!.quantity = "1";
    expect(validateDraft(draft, null)).toMatch(/tax invoice/);
    expect(validateDraft({ ...draft, challanDate: "" }, source)).toMatch(/date/);
    expect(validateDraft({ ...draft, items: [] }, source)).toMatch(/at least one/);
    expect(validateDraft({ ...draft, items: [{ ...draft.items[0]!, name: " " }] }, source)).toMatch(/name/);
    expect(validateDraft({ ...draft, items: [{ ...draft.items[0]!, quantity: "0" }] }, source)).toMatch(/quantity/);
  });

  it("caps the total per invoice line at what is left", () => {
    const draft = base();
    draft.items[1]!.quantity = "1";
    draft.items = [
      { ...draft.items[0]!, quantity: "2" },
      { ...draft.items[0]!, quantity: "1.5" },
      draft.items[1]!,
    ];
    expect(validateDraft(draft, source)).toBe("Invoice line 1 has only 3 left to dispatch; you entered 3.5.");
    draft.items[1]!.quantity = "1";
    expect(validateDraft(draft, source)).toBeNull();
  });

  it("does not cap free-form rows", () => {
    const draft = base();
    draft.items = [{ ...draft.items[0]!, invoiceLine: null, quantity: "99" }];
    expect(validateDraft(draft, source)).toBeNull();
  });

  it("builds the create payload without the client-only remaining field", () => {
    const draft = base();
    draft.items[1]!.quantity = " 1 ";
    const values = toCreateValues("INV-000001", draft);
    expect(values.taxInvoiceCode).toBe("INV-000001");
    expect(values.signatureStamp).toBe("stamp-1");
    expect(toCreateValues("INV-000001", { ...draft, signatureStamp: "" }).signatureStamp).toBe("none");
    expect(values.items[1]).toMatchObject({ quantity: "1" });
    expect(values.items[0]).not.toHaveProperty("remaining");
  });
});

describe("listQuery", () => {
  it("sends only the filters that are set", () => {
    expect(listQuery({ search: "  rao  clinic ", status: "", from: "2026-04-01", to: "" }, 25, 25)).toBe(
      "limit=25&offset=25&search=rao+clinic&from=2026-04-01",
    );
  });
});