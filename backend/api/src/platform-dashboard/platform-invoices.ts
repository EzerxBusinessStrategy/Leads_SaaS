import type { PlatformTenantRecord } from "./dashboard-report.js";
import { escapeHtml, type InvoiceTemplate } from "./invoice-template.js";
import {
  defaultSettingSections,
  formatBasisPoints,
  type InvoiceRulesSettings,
} from "./platform-setting-sections.js";

export type InvoiceStatus = "Open" | "Paid" | "Overdue";

export type PlatformInvoiceRecord = {
  id: string;
  number: string;
  companyId: string;
  tenantCode: string;
  subscriptionCode: string;
  company: string;
  ownerName: string;
  ownerEmail: string;
  adminEmail: string;
  planName: string;
  billingInterval: PlatformTenantRecord["billingInterval"];
  amountMinor: number;
  paidMinor: number;
  currency: "INR";
  periodStart: string;
  periodEnd: string | null;
  dueAt: string | null;
  status: InvoiceStatus;
  issuedAt: string;
  lastSentAt: string | null;
  lastSentTo: string | null;
};

export function formatInvoiceNumber(
  prefix: string,
  sequenceNumber: number,
  padding = 6,
  periodKey = "",
) {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) return "";
  return `${prefix}${periodKey ? `${periodKey}-` : ""}${String(sequenceNumber).padStart(padding, "0")}`;
}

/** Period segment used in numbers when numbering restarts, so numbers stay unique across periods. */
export function invoicePeriodKey(issuedAt: string, resetPeriod: InvoiceRulesSettings["resetPeriod"]) {
  if (resetPeriod === "never") return "";
  const date = new Date(issuedAt);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  return resetPeriod === "yearly" ? year : `${year}${month}`;
}

/** Splits a tax-inclusive amount with integer math; the total payable never changes. */
export function inclusiveTaxSplit(amountMinor: number, taxRateBasisPoints: number) {
  const divisor = 10000 + taxRateBasisPoints;
  const taxMinor = Math.floor((amountMinor * taxRateBasisPoints * 2 + divisor) / (divisor * 2));
  return { taxableMinor: amountMinor - taxMinor, taxMinor };
}

export function invoiceAmountMinor(record: PlatformTenantRecord) {
  return record.billingInterval === "annual"
    ? record.monthlyAmountMinor * 12
    : record.monthlyAmountMinor;
}

export function invoiceStatus(amountMinor: number, paidMinor: number, dueAt: string | null, now: Date): InvoiceStatus {
  if (paidMinor >= amountMinor && amountMinor > 0) return "Paid";
  if (paidMinor >= amountMinor && amountMinor === 0) return "Paid";
  if (dueAt) {
    const due = Date.parse(dueAt);
    if (!Number.isNaN(due) && due < now.getTime()) return "Overdue";
  }
  return "Open";
}

export function buildPlatformInvoices(
  tenants: PlatformTenantRecord[],
  template: InvoiceTemplate,
  now: Date,
  rules: InvoiceRulesSettings = defaultSettingSections.invoice_rules,
): PlatformInvoiceRecord[] {
  const counters = new Map<string, number>();
  return [...tenants]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
    .map((tenant) => {
      const periodKey = invoicePeriodKey(tenant.createdAt, rules.resetPeriod);
      const sequence = rules.startNumber + (counters.get(periodKey) ?? 0);
      counters.set(periodKey, (counters.get(periodKey) ?? 0) + 1);
      const number = formatInvoiceNumber(template.invoicePrefix, sequence, rules.numberPadding, periodKey);
      const amountMinor = invoiceAmountMinor(tenant);
      const dueAt = tenant.renewalAt;
      const paidMinor = amountMinor;
      return {
        id: number,
        number,
        companyId: tenant.id,
        tenantCode: tenant.tenantCode ?? tenant.id,
        subscriptionCode: tenant.subscriptionCode ?? tenant.id,
        company: tenant.name,
        ownerName: tenant.ownerName,
        ownerEmail: tenant.ownerEmail,
        adminEmail: tenant.adminEmail,
        planName: tenant.planName,
        billingInterval: tenant.billingInterval,
        amountMinor,
        paidMinor,
        currency: "INR" as const,
        periodStart: tenant.createdAt,
        periodEnd: tenant.renewalAt,
        dueAt,
        status: invoiceStatus(amountMinor, paidMinor, dueAt, now),
        issuedAt: tenant.createdAt,
        lastSentAt: null,
        lastSentTo: null,
      };
    })
    .sort((left, right) => right.issuedAt.localeCompare(left.issuedAt) || left.number.localeCompare(right.number));
}

/** Platform profile details printed on the invoice where the invoice template leaves them empty. */
export type InvoiceSeller = {
  legalEntity: string;
  registeredAddress: string;
  taxId: string;
  website: string;
  supportEmail: string;
  supportPhone: string;
};

export type InvoiceRenderOptions = {
  seller?: InvoiceSeller;
  /** Content-ID of the email logo attachment; set only when the invoice is emailed. */
  emailLogoCid?: string;
};

export function renderInvoiceHtml(
  invoice: PlatformInvoiceRecord,
  template: InvoiceTemplate,
  rules: InvoiceRulesSettings = defaultSettingSections.invoice_rules,
  options: InvoiceRenderOptions = {},
) {
  const seller = options.seller;
  const address = template.address || seller?.registeredAddress || "";
  const taxId = template.taxId || seller?.taxId || "";
  const legalEntity =
    seller?.legalEntity && seller.legalEntity !== template.businessName ? seller.legalEntity : "";
  const contact = [seller?.supportEmail, seller?.supportPhone, seller?.website].filter(Boolean).join(" · ");
  const emailLogo = options.emailLogoCid
    ? `<img src="cid:${escapeHtml(options.emailLogoCid)}" alt="${escapeHtml(template.businessName)}" style="max-height:48px;max-width:180px;object-fit:contain;margin-bottom:16px" />`
    : "";
  const amount = formatInvoiceMoney(invoice.amountMinor, rules.currencyDisplay);
  const paid = formatInvoiceMoney(invoice.paidMinor, rules.currencyDisplay);
  const taxRows =
    rules.taxMode === "inclusive" && rules.taxRateBasisPoints > 0
      ? (() => {
          const split = inclusiveTaxSplit(invoice.amountMinor, rules.taxRateBasisPoints);
          return `<p class="muted">Taxable value ${escapeHtml(formatInvoiceMoney(split.taxableMinor, rules.currencyDisplay))} · ${escapeHtml(rules.taxLabel)} @ ${escapeHtml(formatBasisPoints(rules.taxRateBasisPoints))}% included ${escapeHtml(formatInvoiceMoney(split.taxMinor, rules.currencyDisplay))}</p>`;
        })()
      : "";
  const due = invoice.dueAt ? formatIstDate(invoice.dueAt) : "—";
  const period = invoice.periodEnd
    ? `${formatIstDate(invoice.periodStart)} – ${formatIstDate(invoice.periodEnd)}`
    : `From ${formatIstDate(invoice.periodStart)}`;
  const logo = template.logoDataUrl
    ? `<img src="${template.logoDataUrl}" alt="${escapeHtml(template.businessName)} logo" style="max-height:64px;max-width:180px;object-fit:contain" />`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(invoice.number)}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #122033; margin: 32px; }
    .sheet { max-width: 760px; margin: 0 auto; border: 1px solid #d7e0ea; padding: 32px; }
    .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
    .brand { color: ${escapeHtml(template.accentColor)}; font-size: 28px; font-weight: 700; }
    .muted { color: #5b6b7c; }
    table { width: 100%; border-collapse: collapse; margin-top: 28px; }
    th, td { text-align: left; padding: 10px 0; border-bottom: 1px solid #e6edf4; }
    .total { font-size: 20px; font-weight: 700; }
    footer { margin-top: 28px; color: #5b6b7c; }
  </style>
</head>
<body>
  <article class="sheet">
    ${emailLogo}
    <div class="top">
      <div>
        ${logo}
        <div class="brand">${escapeHtml(template.businessName)}</div>
        <div class="muted">${escapeHtml(template.headerText)}</div>
        ${legalEntity ? `<p class="muted">${escapeHtml(legalEntity)}</p>` : ""}
        ${address ? `<p>${escapeHtml(address)}</p>` : ""}
        ${taxId ? `<p>Tax ID: ${escapeHtml(taxId)}</p>` : ""}
      </div>
      <div>
        <strong>${escapeHtml(invoice.number)}</strong>
        <div class="muted">Issued ${escapeHtml(formatIstDate(invoice.issuedAt))}</div>
        <div class="muted">Due ${escapeHtml(due)}</div>
        <div>${escapeHtml(invoice.status)}</div>
      </div>
    </div>
    <h1>Bill to</h1>
    <p>
      ${escapeHtml(invoice.company)}<br />
      Tenant ID ${escapeHtml(invoice.tenantCode)}<br />
      Subscription ${escapeHtml(invoice.subscriptionCode)}<br />
      ${escapeHtml(invoice.ownerName)} · ${escapeHtml(invoice.ownerEmail)}
    </p>
    <table>
      <thead>
        <tr><th>Description</th><th>Period</th><th>Amount</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(invoice.planName)} ${escapeHtml(invoice.billingInterval)} subscription</td>
          <td>${escapeHtml(period)}</td>
          <td>${escapeHtml(amount)}</td>
        </tr>
      </tbody>
    </table>
    <p class="total">Total ${escapeHtml(amount)} · Paid ${escapeHtml(paid)}</p>
    ${taxRows}
    ${template.paymentTerms ? `<p>${escapeHtml(template.paymentTerms)}</p>` : ""}
    ${template.notes ? `<p>${escapeHtml(template.notes)}</p>` : ""}
    <footer>${escapeHtml(template.footerText)}${contact ? `<br />Questions: ${escapeHtml(contact)}` : ""}</footer>
  </article>
</body>
</html>`;
}

export function formatInvoiceMoney(amountMinor: number, display: InvoiceRulesSettings["currencyDisplay"]) {
  const formatted = formatInr(amountMinor);
  return display === "code" ? `INR ${formatted.slice(1)}` : formatted;
}

export function formatInr(amountMinor: number) {
  const rupees = Math.trunc(amountMinor / 100);
  const paise = String(Math.abs(amountMinor % 100)).padStart(2, "0");
  return `₹${rupees.toLocaleString("en-IN")}.${paise}`;
}

function formatIstDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date);
}
