import { describe, expect, it } from "vitest";
import {
  formatBillingAmount,
  formatBillingInterval,
  formatIstDateTime,
  parsePlatformBilling,
} from "./tenant-billing";

const payload = {
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000272",
  subscriptionCode: "SUB-000002",
  name: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  planName: "Starter",
  billingInterval: "monthly",
  monthlyAmountMinor: 149900,
  currency: "INR",
  status: "active",
  ownerName: "QA Admin Retest",
  ownerEmail: "qa.clinic.1524@example.test",
  adminName: "QA Admin Retest",
  adminEmail: "qa.clinic.1524@example.test",
  createdAt: "2026-12-14T09:55:31.750Z",
  renewalAt: "2027-01-14T00:00:00.000Z",
  cancelAt: null,
  invoices: [],
  payments: [],
  history: [
    {
      id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3-opened",
      type: "Subscription opened",
      planName: "Starter",
      billingInterval: "monthly",
      amountMinor: 149900,
      status: "active",
      at: "2026-12-14T09:55:31.750Z",
    },
  ],
};

describe("company billing history", () => {
  it("accepts stored tenant billing details and rejects invented invoice rows", () => {
    expect(parsePlatformBilling(payload)?.monthlyAmountMinor).toBe(149900);
    expect(parsePlatformBilling({ ...payload, invoices: [{ id: "inv_2026_1182" }] })).toBeNull();
    expect(
      parsePlatformBilling({
        ...payload,
        invoices: [
          {
            number: "INV-000002",
            amountMinor: 149900,
            paidMinor: 149900,
            status: "Paid",
            dueAt: payload.renewalAt,
            issuedAt: payload.createdAt,
            periodStart: payload.createdAt,
            periodEnd: payload.renewalAt,
            planName: "Starter",
            billingInterval: "monthly",
          },
        ],
      })?.invoices,
    ).toEqual([
      {
        number: "INV-000002",
        amountMinor: 149900,
        paidMinor: 149900,
        status: "Paid",
        dueAt: payload.renewalAt,
        issuedAt: payload.createdAt,
        periodStart: payload.createdAt,
        periodEnd: payload.renewalAt,
        planName: "Starter",
        billingInterval: "monthly",
      },
    ]);
    expect(
      parsePlatformBilling({
        ...payload,
        payments: [
          {
            transaction: "PAY-000002",
            invoice: "INV-000002",
            amountMinor: 149900,
            status: "Succeeded",
            occurredAt: payload.createdAt,
            provider: "Platform billing",
            providerRef: "INV-000002",
            tenantCode: "0000272",
            subscriptionCode: "SUB-000002",
            currency: "INR",
          },
        ],
      })?.payments,
    ).toEqual([
      {
        transaction: "PAY-000002",
        invoice: "INV-000002",
        amountMinor: 149900,
        status: "Paid",
        occurredAt: payload.createdAt,
        provider: "Platform billing",
        providerRef: "INV-000002",
        tenantCode: "0000272",
        subscriptionCode: "SUB-000002",
        currency: "INR",
      },
    ]);
  });

  it("accepts recorded renewals and plan changes with their detail text", () => {
    const history = [
      ...payload.history,
      {
        id: "change-1",
        type: "Plan changed",
        planName: "Growth",
        billingInterval: "monthly",
        amountMinor: 399900,
        status: "active",
        at: "2026-12-20T09:00:00.000Z",
        detail: "Starter to Growth. Prorated by day for 20 of 31 days.",
      },
      {
        id: "change-2",
        type: "Renewal recorded",
        planName: "Growth",
        billingInterval: "monthly",
        amountMinor: 399900,
        status: "active",
        at: "2026-12-21T09:00:00.000Z",
      },
    ];
    const parsed = parsePlatformBilling({ ...payload, history });
    expect(parsed?.history.map((item) => item.type)).toEqual([
      "Subscription opened",
      "Plan changed",
      "Renewal recorded",
    ]);
    expect(parsed?.history[1]?.detail).toContain("Prorated");
    expect(parsed?.history[2]?.detail).toBeUndefined();
    expect(parsePlatformBilling({ ...payload, history: [{ ...history[1], type: "Refund issued" }] })).toBeNull();
  });

  it("formats stored amounts, intervals, and IST dates", () => {
    expect(formatBillingAmount(149900)).toBe("₹1,499.00");
    expect(formatBillingInterval("monthly")).toBe("Monthly");
    expect(formatIstDateTime("2026-12-14T09:55:31.750Z")).toContain("2026");
  });
});
