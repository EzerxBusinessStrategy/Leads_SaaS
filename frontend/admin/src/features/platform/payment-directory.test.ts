import { describe, expect, it } from "vitest";
import { filterRows, filterSchemas } from "./filtering";
import {
  parsePlatformPaymentDetail,
  parsePlatformPaymentList,
  paymentDirectoryRow,
} from "./payment-directory";

const payload = {
  payments: [
    {
      id: "PAY-000001",
      transaction: "PAY-000001",
      companyId: "fe597987-9620-45c3-ab96-4838d07c5635",
      tenantCode: "0000271",
      subscriptionCode: "SUB-000001",
      company: "QA Clinic 1405",
      invoice: "INV-000001",
      provider: "Platform billing",
      amountMinor: 149900,
      currency: "INR",
      status: "Paid",
      occurredAt: "2026-12-14T08:37:50.906Z",
      providerRef: "INV-000001",
    },
  ],
};

describe("payment directory", () => {
  it("maps live platform payment rows with invoice and company identifiers", () => {
    const rows = parsePlatformPaymentList(payload).map(paymentDirectoryRow);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      transaction: "PAY-000001",
      company: "QA Clinic 1405",
      invoice: "INV-000001",
      tenant: "0000271",
      subscription: "SUB-000001",
      status: "Paid",
      currency: "INR",
    });
    expect(rows[0]?.amount).toContain("1,499");
    expect(rows[0]?.date).toContain("2026");
    expect(rows[0]?.date).toMatch(/am|pm/i);
  });

  it("finds a payment by transaction, tenant ID, invoice, or provider reference", () => {
    const rows = parsePlatformPaymentList(payload).map(paymentDirectoryRow);
    const schema = filterSchemas.payments!;
    expect(filterRows(rows, schema, "PAY-000001", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "0000271", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "INV-000001", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "QA Clinic 1405", {}, [])).toHaveLength(1);
  });

  it("maps a stored Succeeded settlement to Paid", () => {
    expect(
      parsePlatformPaymentList({
        payments: [{ ...payload.payments[0], status: "Succeeded" }],
      })[0]?.status,
    ).toBe("Paid");
  });

  it("accepts a live payment detail payload", () => {
    expect(parsePlatformPaymentDetail({ payment: payload.payments[0] })?.transaction).toBe("PAY-000001");
    expect(parsePlatformPaymentDetail({})).toBeNull();
  });
});
