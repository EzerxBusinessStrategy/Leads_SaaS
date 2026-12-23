import { describe, expect, it } from "vitest";
import { defaultInvoiceTemplate, readInvoiceTemplate } from "./invoice-template.js";
import {
  buildPlatformInvoices,
  formatInvoiceNumber,
  inclusiveTaxSplit,
  invoiceAmountMinor,
  renderInvoiceHtml,
} from "./platform-invoices.js";
import type { PlatformTenantRecord } from "./dashboard-report.js";
import { defaultSettingSections } from "./platform-setting-sections.js";
import { formatSender } from "./platform-invoice-mail.js";
import { applyUsageWarnings, type TenantUsageRecord } from "./tenant-usage.js";

const tenant: PlatformTenantRecord = {
  id: "fe597987-9620-45c3-ab96-4838d07c5635",
  tenantCode: "0000271",
  subscriptionCode: "SUB-000001",
  name: "QA Clinic 1405",
  slug: "qa-clinic-1405",
  status: "active",
  planName: "Starter",
  billingInterval: "monthly",
  ownerName: "QA Admin",
  ownerEmail: "qa.clinic.1405@example.test",
  monthlyAmountMinor: 149900,
  renewalAt: "2027-01-14T08:37:50.906Z",
  createdAt: "2026-12-14T08:37:50.906Z",
  industry: null,
  adminId: "15c7ebd7-d034-440f-98ce-7a9371b43986",
  adminName: "QA Admin",
  adminEmail: "qa.clinic.1405@example.test",
};

describe("platform invoices", () => {
  it("creates one live invoice per company from stored subscription amounts", () => {
    const invoices = buildPlatformInvoices([tenant], defaultInvoiceTemplate, new Date("2026-12-16T00:00:00.000Z"));
    expect(invoices).toEqual([
      expect.objectContaining({
        number: "INV-000001",
        tenantCode: "0000271",
        subscriptionCode: "SUB-000001",
        company: "QA Clinic 1405",
        amountMinor: 149900,
        paidMinor: 149900,
        status: "Paid",
      }),
    ]);
    expect(invoiceAmountMinor({ ...tenant, billingInterval: "annual" })).toBe(1798800);
    expect(formatInvoiceNumber("INV-", 2)).toBe("INV-000002");
  });

  it("renders escaped invoice HTML from the saved template", () => {
    const html = renderInvoiceHtml(
      buildPlatformInvoices([tenant], defaultInvoiceTemplate, new Date("2026-12-16T00:00:00.000Z"))[0]!,
      { ...defaultInvoiceTemplate, businessName: "CRMS <Admin>", headerText: "Subscription" },
    );
    expect(html).toContain("QA Clinic 1405");
    expect(html).toContain("0000271");
    expect(html).toContain("SUB-000001");
    expect(html).toContain("Paid");
    expect(html).toContain("CRMS &lt;Admin&gt;");
    expect(html).not.toContain("<Admin>");
  });

  it("rejects an unsafe logo payload", () => {
    expect(
      readInvoiceTemplate({
        ...defaultInvoiceTemplate,
        logoDataUrl: "javascript:alert(1)",
      }),
    ).toBe("Upload a PNG, JPEG, or WebP logo smaller than 180 KB.");
  });

  it("applies start number, padding, and yearly restart to numbering", () => {
    const rules = { ...defaultSettingSections.invoice_rules, startNumber: 100, numberPadding: 4, resetPeriod: "yearly" as const };
    const later = { ...tenant, id: "b", createdAt: "2026-12-20T08:00:00.000Z" };
    const nextYear = { ...tenant, id: "c", createdAt: "2027-02-01T08:00:00.000Z" };
    const numbers = buildPlatformInvoices([tenant, later, nextYear], defaultInvoiceTemplate, new Date("2027-03-01T00:00:00.000Z"), rules)
      .map((invoice) => invoice.number)
      .sort();
    expect(numbers).toEqual(["INV-2026-0100", "INV-2026-0101", "INV-2027-0100"]);
  });

  it("splits tax-inclusive amounts without changing the total", () => {
    expect(inclusiveTaxSplit(118000, 1800)).toEqual({ taxableMinor: 100000, taxMinor: 18000 });
    const split = inclusiveTaxSplit(149900, 1800);
    expect(split.taxableMinor + split.taxMinor).toBe(149900);
    const rules = { ...defaultSettingSections.invoice_rules, taxMode: "inclusive" as const, taxRateBasisPoints: 1800, currencyDisplay: "code" as const };
    const html = renderInvoiceHtml(
      buildPlatformInvoices([tenant], defaultInvoiceTemplate, new Date("2026-12-16T00:00:00.000Z"))[0]!,
      defaultInvoiceTemplate,
      rules,
    );
    expect(html).toContain("GST @ 18% included");
    expect(html).toContain("INR 1,499.00");
  });

  it("applies the configured sender name only to bare addresses", () => {
    expect(formatSender("billing@example.com", "CRMS Billing")).toBe("CRMS Billing <billing@example.com>");
    expect(formatSender("Team <billing@example.com>", "CRMS")).toBe("Team <billing@example.com>");
    expect(formatSender("billing@example.com", "Bad <x>")).toBe("billing@example.com");
    expect(formatSender("billing@example.com")).toBe("billing@example.com");
  });

  it("raises near-limit usage alerts at the configured percentages", () => {
    const usage = {
      alert: "Within limit",
      storageBytes: 85,
      storageLimitBytes: 100,
      emailsSent: 10,
      emailLimit: 100,
      apiRequests: 90,
      apiLimit: 100,
    } as TenantUsageRecord;
    const thresholds = { storageWarningPercent: 80, emailWarningPercent: 80, apiWarningPercent: 95 };
    expect(applyUsageWarnings(usage, thresholds).alert).toBe("Near storage limit");
    expect(applyUsageWarnings(usage, { ...thresholds, apiWarningPercent: 90 }).alert).toBe("Near multiple limits");
    expect(applyUsageWarnings({ ...usage, alert: "Exceeded storage" }, thresholds).alert).toBe("Exceeded storage");
    expect(applyUsageWarnings({ ...usage, storageLimitBytes: null }, thresholds).alert).toBe("Within limit");
  });
});
