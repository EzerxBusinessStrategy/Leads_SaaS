import { describe, expect, it } from "vitest";
import { buildPlatformPayments, paymentCodeFromInvoice } from "./platform-payments.js";
import type { PlatformInvoiceRecord } from "./platform-invoices.js";

const invoice: PlatformInvoiceRecord = {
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
  lastSentAt: null,
  lastSentTo: null,
};

describe("platform payments", () => {
  it("maps one live settlement record per platform invoice", () => {
    expect(paymentCodeFromInvoice("INV-000001")).toBe("PAY-000001");
    expect(buildPlatformPayments([invoice])).toEqual([
      expect.objectContaining({
        transaction: "PAY-000001",
        company: "QA Clinic 1405",
        invoice: "INV-000001",
        amountMinor: 149900,
        status: "Succeeded",
        provider: "Platform billing",
        providerRef: "INV-000001",
      }),
    ]);
  });

  it("marks a generated invoice as paid and keeps a stored refund", () => {
    expect(buildPlatformPayments([invoice])[0]?.status).toBe("Succeeded");
    expect(
      buildPlatformPayments([invoice], [
        {
          id: "PAY-000001",
          transaction: "PAY-000001",
          companyId: invoice.companyId,
          tenantCode: invoice.tenantCode,
          subscriptionCode: invoice.subscriptionCode,
          company: invoice.company,
          invoice: invoice.number,
          provider: "Platform billing",
          amountMinor: invoice.amountMinor,
          currency: "INR",
          status: "Refunded",
          occurredAt: invoice.issuedAt,
          providerRef: invoice.number,
        },
      ])[0]?.status,
    ).toBe("Refunded");
  });
});
