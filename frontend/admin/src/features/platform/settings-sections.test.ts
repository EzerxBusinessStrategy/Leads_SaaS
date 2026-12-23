import { describe, expect, it } from "vitest";

import {
  isDirty,
  previewInvoiceNumber,
  readSettingSection,
  readSettingSections,
  settingSectionKeys,
  toDraft,
  toPayload,
} from "./settings-sections";

describe("platform settings sections", () => {
  it("converts server values to form strings and back for invoice rules", () => {
    const draft = toDraft({ startNumber: 5, numberPadding: 6, taxRateBasisPoints: 1850, taxMode: "inclusive" });
    expect(draft).toMatchObject({ startNumber: "5", taxRatePercent: "18.5", taxMode: "inclusive" });
    expect(toPayload("invoice_rules", draft)).toMatchObject({ taxRateBasisPoints: 1850, startNumber: "5" });
    expect(toPayload("invoice_rules", { ...draft, taxRatePercent: "" })).toMatchObject({ taxRateBasisPoints: null });
  });

  it("joins reminder days and keeps images nullable", () => {
    const draft = toDraft({ renewalReminderDays: [14, 7, 1], logoDataUrl: null });
    expect(draft).toEqual({ renewalReminderDays: "14, 7, 1", logoDataUrl: null });
    expect(toPayload("billing_policy", draft)).toEqual(draft);
  });

  it("detects changes against the saved values", () => {
    expect(isDirty({ a: "1", b: null }, { a: "1", b: null })).toBe(false);
    expect(isDirty({ a: "1" }, { a: "2" })).toBe(true);
    expect(isDirty({ a: "1", b: null }, { a: "1" })).toBe(false);
  });

  it("previews the next invoice number from numbering fields", () => {
    expect(previewInvoiceNumber("INV-", { startNumber: "12", numberPadding: "6", resetPeriod: "never" })).toBe(
      "INV-000012",
    );
    expect(
      previewInvoiceNumber("INV-", { startNumber: "1", numberPadding: "4", resetPeriod: "yearly" }, new Date("2026-12-21T00:00:00Z")),
    ).toBe("INV-2026-0001");
    expect(previewInvoiceNumber("INV-", { startNumber: "0", numberPadding: "6", resetPeriod: "never" })).toBe("");
  });

  it("reads a complete section list and rejects partial ones", () => {
    const sections = settingSectionKeys.map((key) => ({ key, values: { a: 1 }, version: 0, updatedAt: null, updatedBy: "" }));
    expect(readSettingSections({ sections })?.length).toBe(settingSectionKeys.length);
    expect(readSettingSections({ sections: sections.slice(1) })).toBeNull();
    expect(readSettingSection({ key: "nope", values: {}, version: 1 })).toBeNull();
  });
});
