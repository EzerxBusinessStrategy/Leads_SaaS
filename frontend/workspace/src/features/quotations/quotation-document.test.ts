import { describe, expect, it } from "vitest";
import type { DemoRecord } from "../workspace/mock-data";
import { quotationDocumentFromRecord, quotationPdfFilename } from "./quotation-document";
import { buildQuotationPdf } from "./quotation-pdf";

const record: DemoRecord = {
  id: "QT-000008",
  name: "Rao Clinic",
  detail: "MRI service",
  kind: "Quotation",
  status: "Draft",
  owner: "Owner",
  amount: 1180,
  updated: "Just now",
  leadId: "LD-000001",
  quotation: {
    date: "2026-12-22",
    expiry: "2027-01-05",
    currency: "INR",
    documentType: "Domestic",
    total: "1180.00",
    email: "asha@rao.test",
  },
  invoiceDetails: [
    { section: "Customer details", fields: [{ label: "Billing address", value: "12 Lake Road" }] },
    {
      section: "Items",
      fields: [
        { label: "Item 1: Item name", value: "Scan" },
        { label: "Item 1: Quantity", value: "1" },
        { label: "Item 1: Amount", value: "1180.00" },
      ],
    },
    { section: "Amount summary", fields: [{ label: "Subtotal", value: "1000.00" }, { label: "Grand total", value: "1180.00" }] },
    { section: "Terms and conditions", fields: [{ label: "Term 1", value: "Payment due in 15 days." }] },
  ],
};

describe("quotation document", () => {
  it("maps a saved quotation into a printable commercial document", () => {
    const document = quotationDocumentFromRecord(record, { name: "Aster Health" });
    expect(document).toMatchObject({
      code: "QT-000008",
      date: "22/12/2026",
      expiry: "05/01/2027",
      customerName: "Rao Clinic",
      customerEmail: "asha@rao.test",
      companyName: "Aster Health",
      total: "1180.00",
    });
    expect(document.items[0]?.name).toBe("Scan");
    expect(document.terms).toEqual(["Payment due in 15 days."]);
    expect(quotationPdfFilename(document)).toBe("QT-000008.pdf");
  });

  it("builds a PDF that starts with the PDF header", () => {
    const bytes = buildQuotationPdf(quotationDocumentFromRecord(record, { name: "Aster Health" }));
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("QUOTATION");
    expect(text).toContain("QT-000008");
    expect(text).toContain("Rao Clinic");
    expect(text).toContain("Bill to");
    expect(text).toContain("Ship to");
    expect(text).toContain("Authorized signatory");
    expect(bytes.byteLength).toBeGreaterThan(400);
  });

  it("embeds a JPEG signature stamp in the quotation PDF", () => {
    const jpeg = Uint8Array.from(
      atob(
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
      ),
      (char) => char.charCodeAt(0),
    );
    const bytes = buildQuotationPdf(quotationDocumentFromRecord(record, { name: "Aster Health" }), {
      jpegBytes: jpeg,
      width: 1,
      height: 1,
    });
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text).toContain("/DCTDecode");
    expect(text).toContain("/Im1");
    expect(bytes.byteLength).toBeGreaterThan(jpeg.byteLength);
  });
});
