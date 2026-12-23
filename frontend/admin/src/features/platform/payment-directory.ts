import type { PlatformRow } from "./data";
import { formatInr } from "./tenant-directory";

export type PlatformPayment = {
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
  status: "Paid" | "Pending" | "Failed" | "Refunded";
  occurredAt: string | null;
  providerRef: string;
};

const statuses = new Set(["Paid", "Pending", "Failed", "Refunded"]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformPaymentList(value: unknown): PlatformPayment[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const payments = (value as { payments?: unknown }).payments;
  if (!Array.isArray(payments)) return [];
  const seen = new Set<string>();
  return payments.flatMap((entry) => {
    const record = readPayment(entry);
    if (!record || seen.has(record.transaction)) return [];
    seen.add(record.transaction);
    return [record];
  });
}

export function parsePlatformPaymentDetail(value: unknown): PlatformPayment | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return parsePlatformPaymentList({ payments: [(value as { payment?: unknown }).payment] })[0] ?? null;
}

export function paymentDirectoryRow(record: PlatformPayment): PlatformRow {
  return {
    id: record.transaction,
    transaction: record.transaction,
    company: record.company,
    companyId: record.companyId,
    tenant: record.tenantCode,
    subscription: record.subscriptionCode,
    invoice: record.invoice,
    provider: record.provider,
    amount: formatInr(record.amountMinor),
    currency: record.currency,
    status: record.status,
    date: record.occurredAt ? formatIstDateTime(record.occurredAt) : "—",
    occurredAt: record.occurredAt ? formatIstDateTime(record.occurredAt) : "—",
    providerRef: record.providerRef,
  };
}

function readPayment(value: unknown): PlatformPayment | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.transaction !== "string" || typeof row.companyId !== "string") return null;
  if (typeof row.company !== "string" || typeof row.invoice !== "string") return null;
  if (typeof row.provider !== "string" || typeof row.providerRef !== "string") return null;
  if (typeof row.tenantCode !== "string" || typeof row.subscriptionCode !== "string") return null;
  const status = row.status === "Succeeded" ? "Paid" : row.status;
  if (typeof status !== "string" || !statuses.has(status)) return null;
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
    status: status as PlatformPayment["status"],
    occurredAt: row.occurredAt,
    providerRef: row.providerRef,
  };
}

function readAmount(value: unknown) {
  const amount = typeof value === "string" ? Number(value) : value;
  return typeof amount === "number" && Number.isInteger(amount) && amount >= 0 ? amount : null;
}

function formatIstDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: platformTimeZone,
  }).format(date);
}
