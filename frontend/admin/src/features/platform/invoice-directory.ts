import type { PlatformRow } from "./data";
import { formatInr } from "./tenant-directory";

export type PlatformInvoice = {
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
  billingInterval: "monthly" | "annual";
  amountMinor: number;
  paidMinor: number;
  currency: "INR";
  periodStart: string;
  periodEnd: string | null;
  dueAt: string | null;
  status: "Open" | "Paid" | "Overdue";
  issuedAt: string;
};

const statuses = new Set(["Open", "Paid", "Overdue"]);
const intervals = new Set(["monthly", "annual"]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformInvoiceList(value: unknown): PlatformInvoice[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const invoices = (value as { invoices?: unknown }).invoices;
  if (!Array.isArray(invoices)) return [];
  const seen = new Set<string>();
  return invoices.flatMap((entry) => {
    const record = readInvoice(entry);
    if (!record || seen.has(record.number)) return [];
    seen.add(record.number);
    return [record];
  });
}

export function parsePlatformInvoiceDetail(value: unknown): { invoice: PlatformInvoice; html: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as { invoice?: unknown; html?: unknown };
  if (typeof body.html !== "string" || !body.html) return null;
  const invoice = parsePlatformInvoiceList({ invoices: [body.invoice] })[0];
  return invoice ? { invoice, html: body.html } : null;
}

export function invoiceDirectoryRow(record: PlatformInvoice): PlatformRow {
  return {
    id: record.number,
    number: record.number,
    company: record.company,
    companyId: record.companyId,
    tenant: record.tenantCode,
    subscription: record.subscriptionCode,
    plan: record.planName,
    interval: record.billingInterval === "annual" ? "Annual" : "Monthly",
    owner: record.ownerName,
    email: record.adminEmail,
    currency: record.currency,
    total: formatInr(record.amountMinor),
    paid: formatInr(record.paidMinor),
    due: record.dueAt ? formatIstDateTime(record.dueAt) : "—",
    status: record.status,
    period: record.periodEnd
      ? `${formatIstDateTime(record.periodStart)} – ${formatIstDateTime(record.periodEnd)}`
      : `From ${formatIstDateTime(record.periodStart)}`,
    issued: formatIstDateTime(record.issuedAt),
    issuedAt: formatIstDateTime(record.issuedAt),
    ownerEmail: record.ownerEmail,
    adminEmail: record.adminEmail,
  };
}

function readInvoice(value: unknown): PlatformInvoice | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.number !== "string" || typeof row.companyId !== "string") return null;
  if (typeof row.company !== "string" || typeof row.tenantCode !== "string") return null;
  if (typeof row.subscriptionCode !== "string" || typeof row.planName !== "string") return null;
  if (typeof row.ownerName !== "string" || typeof row.ownerEmail !== "string") return null;
  if (typeof row.adminEmail !== "string" || typeof row.periodStart !== "string") return null;
  if (typeof row.issuedAt !== "string" || typeof row.status !== "string" || !statuses.has(row.status)) {
    return null;
  }
  if (typeof row.billingInterval !== "string" || !intervals.has(row.billingInterval)) return null;
  if (row.currency !== "INR") return null;
  const amountMinor = readAmount(row.amountMinor);
  const paidMinor = readAmount(row.paidMinor);
  if (amountMinor === null || paidMinor === null) return null;
  if (row.periodEnd !== null && typeof row.periodEnd !== "string") return null;
  if (row.dueAt !== null && typeof row.dueAt !== "string") return null;
  return {
    id: typeof row.id === "string" ? row.id : row.number,
    number: row.number,
    companyId: row.companyId,
    tenantCode: row.tenantCode,
    subscriptionCode: row.subscriptionCode,
    company: row.company,
    ownerName: row.ownerName,
    ownerEmail: row.ownerEmail,
    adminEmail: row.adminEmail,
    planName: row.planName,
    billingInterval: row.billingInterval as "monthly" | "annual",
    amountMinor,
    paidMinor,
    currency: "INR",
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    dueAt: row.dueAt,
    status: row.status as PlatformInvoice["status"],
    issuedAt: row.issuedAt,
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
