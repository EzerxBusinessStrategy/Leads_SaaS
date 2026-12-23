import { describe, expect, it } from "vitest";
import {
  readDashboardFilters,
  readLeadCreate,
  readLeadPatch,
  readPaymentCreate,
  readPaymentPatch,
} from "./tenant-input.js";

describe("lead input", () => {
  it("normalizes a new lead and ignores client-supplied tenant fields", () => {
    const input = readLeadCreate({
      firstName: "  Asha ",
      lastName: "Rao",
      email: "asha@example.com",
      countryIso: "in",
      amount: 1250.5,
      tenantId: "another-tenant",
      ownerRef: "someone-else",
    });
    expect(input).toEqual({
      firstName: "Asha",
      lastName: "Rao",
      email: "asha@example.com",
      phone: "",
      organization: "",
      purpose: "",
      requestFor: "",
      address: "",
      countryIso: "IN",
      origin: "Manual entry",
      leadDirection: "Inbound",
      amount: "1250.5",
    });
  });

  it("accepts outbound leads and rejects an unknown lead type", () => {
    expect(readLeadCreate({ firstName: "Asha", leadDirection: "Outbound" })).toMatchObject({
      leadDirection: "Outbound",
    });
    expect(readLeadCreate({ firstName: "Asha", leadDirection: "Referral" })).toBe(
      "Choose inbound or outbound.",
    );
    expect(readLeadPatch({ leadDirection: "Outbound" })).toEqual({ leadDirection: "Outbound" });
    expect(readLeadPatch({ leadDirection: "Website" })).toBe("Choose inbound or outbound.");
  });

  it("rejects leads without an identity, bad email, or inexact money", () => {
    expect(readLeadCreate({ email: "a@b.co" })).toBe("Enter a name or organization for this lead.");
    expect(readLeadCreate({ firstName: "A", email: "nope" })).toBe("Enter a valid email.");
    expect(readLeadCreate({ firstName: "A", amount: "12.345" })).toBe("Enter a valid lead value.");
    expect(readLeadCreate({ firstName: "A", amount: -1 })).toBe("Enter a valid lead value.");
    expect(readLeadCreate({ firstName: "A\u0000" })).toBe("Enter a valid first name.");
  });

  it("accepts only known lead patch fields", () => {
    expect(readLeadPatch({ status: "Contacted", deleted: false })).toEqual({
      status: "Contacted",
      deleted: false,
    });
    expect(readLeadPatch({ tenantId: "x" })).toBe("This lead field cannot be changed.");
    expect(readLeadPatch({ ownerRef: "x" })).toBe("This lead field cannot be changed.");
    expect(readLeadPatch({})).toBe("Provide at least one change.");
  });

  it("validates lead value as exact money text", () => {
    expect(readLeadPatch({ amount: "1250.50" })).toEqual({ amount: "1250.50" });
    expect(readLeadPatch({ amount: "" })).toEqual({ amount: "0" });
    expect(readLeadPatch({ amount: "-5" })).toBe("Enter a valid lead value.");
    expect(readLeadPatch({ amount: true })).toBe("Enter a valid lead value.");
  });

  it("validates follow-ups", () => {
    expect(readLeadPatch({ followUp: null })).toEqual({ followUp: null });
    expect(readLeadPatch({ followUp: { action: "Call", date: "2026-12-24" } })).toEqual({
      followUp: { action: "Call", date: "2026-12-24" },
    });
    expect(readLeadPatch({ followUp: { action: "Call", date: "2026-02-30" } })).toBe(
      "Choose a valid follow-up date.",
    );
    expect(readLeadPatch({ followUp: { action: "", date: "2026-12-24" } })).toBe(
      "Enter the follow-up action.",
    );
  });
});

describe("payment input", () => {
  it("validates new payments and status changes", () => {
    expect(readPaymentCreate({ name: "Invoice 1", amount: "500", leadCode: "LD-000004" })).toEqual({
      name: "Invoice 1",
      detail: "",
      amount: "500",
      leadCode: "LD-000004",
      taxInvoiceCode: null,
    });
    expect(readPaymentCreate({ name: "A", taxInvoiceCode: "INV-000002" })).toMatchObject({
      taxInvoiceCode: "INV-000002",
    });
    expect(readPaymentCreate({ name: "A", taxInvoiceCode: "bad" })).toBe("Choose a valid tax invoice.");
    expect(readPaymentCreate({ name: "" })).toBe("Enter a payment name.");
    expect(readPaymentCreate({ name: "A", leadCode: "bad" })).toBe("Choose a valid related lead.");
    expect(readPaymentPatch({ status: "Received" })).toEqual({ status: "Received" });
    expect(readPaymentPatch({ status: "Paid in full" })).toBe("Choose a valid payment status.");
    expect(readPaymentPatch({ status: "Received", amount: "1" })).toBe(
      "Only the payment status can be changed.",
    );
  });
});

describe("dashboard filters", () => {
  it("parses a complete filter set", () => {
    expect(
      readDashboardFilters({
        from: "2026-12-01",
        to: "2026-12-21",
        owner: "admin@example.com",
        status: "Qualified",
        source: "Website",
        minAmount: "100",
        maxAmount: "2500.50",
        timezone: "Asia/Kolkata",
      }),
    ).toEqual({
      from: "2026-12-01",
      to: "2026-12-21",
      owner: "admin@example.com",
      status: "Qualified",
      source: "Website",
      minAmount: "100",
      maxAmount: "2500.50",
      timezone: "Asia/Kolkata",
    });
  });

  it("treats empty values as unset and rejects invalid ranges", () => {
    expect(readDashboardFilters({ from: "", owner: "" })).toEqual({});
    expect(readDashboardFilters({ from: "2026-12-21", to: "2026-12-01" })).toBe(
      "The start date must be on or before the end date.",
    );
    expect(readDashboardFilters({ minAmount: "10", maxAmount: "5" })).toBe(
      "The minimum value must not exceed the maximum value.",
    );
    expect(readDashboardFilters({ from: "21/12/2026" })).toBe("Choose a valid date range.");
    expect(readDashboardFilters({ status: ["a", "b"] })).toBe("Choose a valid filter.");
    expect(readDashboardFilters({ timezone: "Asia/Kolkata; drop table" })).toBe("Choose a valid time zone.");
  });
});
