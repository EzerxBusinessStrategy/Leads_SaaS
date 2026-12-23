import { asRecord, count, parseJson, str } from "./tenant-records.js";

export type TenantCreditNote = {
  code: string;
  taxInvoiceCode: string;
  leadCode: string;
  leadName: string;
  customerName: string;
  creditNoteDate: string;
  currency: string;
  invoiceTotal: string;
  amount: string;
  reason: string;
  status: "Issued";
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type CreditNotePage = { total: number; items: TenantCreditNote[] };

export type EligibleCreditInvoice = {
  code: string;
  customerName: string;
  invoiceDate: string;
  currency: string;
  total: string;
  credited: string;
  remaining: string;
  leadCode: string;
  status: "Issued";
};

export type EligibleCreditInvoicePage = { total: number; items: EligibleCreditInvoice[] };

export function parseTenantCreditNote(value: unknown): TenantCreditNote | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const status = str(record, "status");
  const fields = {
    code: str(record, "code"),
    taxInvoiceCode: str(record, "taxInvoiceCode"),
    leadCode: str(record, "leadCode"),
    leadName: str(record, "leadName"),
    customerName: str(record, "customerName"),
    creditNoteDate: str(record, "creditNoteDate"),
    currency: str(record, "currency"),
    invoiceTotal: str(record, "invoiceTotal"),
    amount: str(record, "amount"),
    reason: str(record, "reason"),
    ownerRef: str(record, "ownerRef"),
    ownerName: str(record, "ownerName"),
    createdAt: str(record, "createdAt"),
    updatedAt: str(record, "updatedAt"),
  };
  if (Object.values(fields).some((field) => field === null) || status !== "Issued") return null;
  return { ...(fields as { [Key in keyof typeof fields]: string }), status };
}

export function parseCreditNotePage(value: unknown): CreditNotePage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: TenantCreditNote[] = [];
  for (const item of record.items) {
    const parsed = parseTenantCreditNote(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  return { total, items };
}

export function parseEligibleCreditInvoice(value: unknown): EligibleCreditInvoice | null {
  const record = asRecord(value);
  if (!record) return null;
  const status = str(record, "status");
  const fields = {
    code: str(record, "code"),
    customerName: str(record, "customerName"),
    invoiceDate: str(record, "invoiceDate"),
    currency: str(record, "currency"),
    total: str(record, "total"),
    credited: str(record, "credited"),
    remaining: str(record, "remaining"),
    leadCode: str(record, "leadCode"),
  };
  if (Object.values(fields).some((field) => field === null) || status !== "Issued") return null;
  return { ...(fields as { [Key in keyof typeof fields]: string }), status };
}

export function parseEligibleCreditInvoicePage(value: unknown): EligibleCreditInvoicePage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: EligibleCreditInvoice[] = [];
  for (const item of record.items) {
    const parsed = parseEligibleCreditInvoice(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  return { total, items };
}
