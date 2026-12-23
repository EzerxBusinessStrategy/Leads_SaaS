import type { PlatformInvoiceRecord } from "./platform-invoices.js";

export type PaymentStatus = "Paid" | "Succeeded" | "Pending" | "Failed" | "Refunded";

export type PlatformPaymentRecord = {
  id: string;
  transaction: string;
  companyId: string;
  tenantCode: string;
  subscriptionCode: string;
  company: string;
  invoice: string;
  provider: string;
  amountMinor: number;
  currency: "INR";
  status: PaymentStatus;
  occurredAt: string | null;
  providerRef: string;
};

const paymentStatuses = new Set<PaymentStatus>(["Succeeded", "Pending", "Failed", "Refunded"]);

export function paymentCodeFromInvoice(invoiceNumber: string) {
  const digits = invoiceNumber.replace(/\D/g, "");
  if (!digits) return "";
  return `PAY-${digits.padStart(6, "0")}`;
}

export function invoiceIsSettled(invoice: PlatformInvoiceRecord) {
  return invoice.status === "Paid" || (invoice.amountMinor > 0 && invoice.paidMinor >= invoice.amountMinor);
}

export function buildPlatformPayments(
  invoices: PlatformInvoiceRecord[],
  stored: PlatformPaymentRecord[] = [],
): PlatformPaymentRecord[] {
  const storedByInvoice = new Map(stored.map((item) => [item.invoice, item]));
  return invoices.map((invoice) => {
    const existing = storedByInvoice.get(invoice.number);
    const settled = invoiceIsSettled(invoice);
    const status =
      existing?.status === "Failed" || existing?.status === "Refunded"
        ? existing.status
        : settled
          ? "Succeeded"
          : "Pending";
    const transaction = paymentCodeFromInvoice(invoice.number) || existing?.transaction || invoice.number;
    return {
      id: transaction,
      transaction,
      companyId: invoice.companyId,
      tenantCode: invoice.tenantCode,
      subscriptionCode: invoice.subscriptionCode,
      company: invoice.company,
      invoice: invoice.number,
      provider: existing?.provider || "Platform billing",
      amountMinor: invoice.amountMinor,
      currency: "INR",
      status,
      occurredAt: existing?.occurredAt ?? invoice.issuedAt,
      providerRef: existing?.providerRef || invoice.number,
    };
  });
}

export function parsePlatformPaymentRecords(value: unknown): PlatformPaymentRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const record = readPayment(entry);
    return record ? [record] : [];
  });
}

function readPayment(value: unknown): PlatformPaymentRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.transaction !== "string" || typeof row.companyId !== "string") return null;
  if (typeof row.company !== "string" || typeof row.invoice !== "string") return null;
  if (typeof row.provider !== "string" || typeof row.providerRef !== "string") return null;
  if (typeof row.tenantCode !== "string" || typeof row.subscriptionCode !== "string") return null;
  if (typeof row.status !== "string" || !paymentStatuses.has(row.status as PaymentStatus)) return null;
  if (row.currency !== "INR") return null;
  const amountMinor = readAmount(row.amountMinor);
  if (amountMinor === null) return null;
  if (row.occurredAt !== null && typeof row.occurredAt !== "string") return null;
  return {
    id: typeof row.id === "string" ? row.id : row.transaction,
    transaction: row.transaction,
    companyId: row.companyId,
    tenantCode: row.tenantCode,
    subscriptionCode: row.subscriptionCode,
    company: row.company,
    invoice: row.invoice,
    provider: row.provider,
    amountMinor,
    currency: "INR",
    status: row.status as PaymentStatus,
    occurredAt: row.occurredAt,
    providerRef: row.providerRef,
  };
}

function readAmount(value: unknown) {
  const amount = typeof value === "string" ? Number(value) : value;
  return typeof amount === "number" && Number.isInteger(amount) && amount >= 0 ? amount : null;
}
