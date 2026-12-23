import { describe, expect, it } from "vitest";
import { filterRows, filterSchemas } from "./filtering";
import {
  invoiceDirectoryRow,
  parsePlatformInvoiceDetail,
  parsePlatformInvoiceList,
} from "./invoice-directory";

const payload = {
  invoices: [
    {
      id: "INV-000001",
      number: "INV-000001",
      companyId: "fe597987-9620-45c3-ab96-4838d07c5635",
      tenantCode: "0000271",
      subscriptionCode: "SUB-000001",
      company: "QA Clinic 1405",
      ownerName: "QA Admin",
      ownerEmail: "qa.clinic.1405@example.test",
      adminEmail: "qa.clinic.1405@example.test",
      planName: "Starter",
      billingInterval: "monthly",
      amountMinor: 149900,
      paidMinor: 149900,
      currency: "INR",
      periodStart: "2026-12-14T08:37:50.906Z",
      periodEnd: "2027-01-14T08:37:50.906Z",
      dueAt: "2027-01-14T08:37:50.906Z",
      status: "Paid",
      issuedAt: "2026-12-14T08:37:50.906Z",
    },
  ],
};

describe("invoice directory", () => {
  it("maps live invoices with tenant and subscription identifiers", () => {
    const rows = parsePlatformInvoiceList(payload).map(invoiceDirectoryRow);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      number: "INV-000001",
      company: "QA Clinic 1405",
      tenant: "0000271",
      subscription: "SUB-000001",
      status: "Paid",
    });
    expect(rows[0]?.total).toContain("1,499");
    expect(rows[0]?.paid).toContain("1,499");
    expect(rows[0]?.issued).toContain("2026");
    expect(rows[0]?.due).toContain("2027");
  });

  it("finds an invoice by invoice number, tenant ID, or subscription ID", () => {
    const rows = parsePlatformInvoiceList(payload).map(invoiceDirectoryRow);
    const schema = filterSchemas.billing!;
    expect(filterRows(rows, schema, "INV-000001", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "0000271", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "SUB-000001", {}, [])).toHaveLength(1);
  });

  it("accepts a live invoice preview payload and rejects a missing document", () => {
    expect(
      parsePlatformInvoiceDetail({
        invoice: payload.invoices[0],
        html: "<!DOCTYPE html><html><body>INV-000001</body></html>",
      })?.invoice.number,
    ).toBe("INV-000001");
    expect(parsePlatformInvoiceDetail({ invoice: payload.invoices[0] })).toBeNull();
  });
});
