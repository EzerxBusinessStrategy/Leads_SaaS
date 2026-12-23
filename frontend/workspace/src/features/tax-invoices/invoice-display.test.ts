import { describe, expect, it } from "vitest";
import { displayInvoiceDate, displayInvoiceDateTime, displayInvoiceDetailValue } from "./invoice-display";

describe("invoice display", () => {
  it("formats stored dates for people reading the list", () => {
    expect(displayInvoiceDate("2026-12-23")).toBe("23 Dec 2026");
    expect(displayInvoiceDate("")).toBe("Not available");
    expect(displayInvoiceDate("23 Dec 2026")).toBe("23 Dec 2026");
  });

  it("formats amount summary values as currency", () => {
    expect(displayInvoiceDetailValue("Amount summary", "Grand total", "21240.00", "INR")).toBe("₹21,240.00");
    expect(displayInvoiceDetailValue("Amount summary", "Subtotal", "18000.00", "INR")).toBe("₹18,000.00");
    expect(displayInvoiceDetailValue("Invoice header", "Invoice date", "2026-12-23", "INR")).toBe("23 Dec 2026");
    expect(displayInvoiceDetailValue("Invoice header", "Invoice number", "INV-000002", "INR")).toBe("INV-000002");
    expect(displayInvoiceDetailValue("Customer details", "Customer / organization name", "", "INR")).toBe("Not available");
    expect(displayInvoiceDetailValue("Credit note details", "Original invoice total", "295000.00", "INR")).toBe("₹2,95,000.00");
    expect(displayInvoiceDetailValue("Credit note details", "Deduction amount", "150.50", "INR")).toBe("₹150.50");
  });

  it("formats timestamps in Indian locale", () => {
    expect(displayInvoiceDateTime("not-a-date")).toBe("not-a-date");
    expect(displayInvoiceDateTime("2026-12-23T09:05:08.000Z")).toMatch(/23 Dec 2026/);
  });
});
