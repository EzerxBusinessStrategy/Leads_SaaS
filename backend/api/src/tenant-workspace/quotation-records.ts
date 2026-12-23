import type { InvoiceDetailSection } from "./invoicing-input.js";
import { quotationDocumentTypes, type QuotationDocumentType } from "./quotation-input.js";
import { asRecord, count, parseJson, str, type JsonRecord } from "./tenant-records.js";

export type TenantQuotation = {
  code: string;
  leadCode: string | null;
  leadName: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  documentType: QuotationDocumentType;
  quotationDate: string;
  expiryDate: string;
  currency: string;
  subtotal: string | null;
  taxAmount: string | null;
  total: string | null;
  status: "Draft" | "Sent" | "Accepted" | "Rejected";
  expired: boolean;
  details: InvoiceDetailSection[];
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type QuotationPage = { total: number; items: TenantQuotation[] };

export function nullableString(record: JsonRecord, key: string): string | null | undefined {
  const value = record[key];
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? value : undefined;
}

export function parseDetails(value: unknown): InvoiceDetailSection[] | null {
  if (!Array.isArray(value)) return null;
  const sections: InvoiceDetailSection[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const section = record ? str(record, "section") : null;
    if (!record || section === null || !Array.isArray(record.fields)) return null;
    const fields: InvoiceDetailSection["fields"] = [];
    for (const field of record.fields) {
      const fieldRecord = asRecord(field);
      const label = fieldRecord ? str(fieldRecord, "label") : null;
      const fieldValue = fieldRecord ? str(fieldRecord, "value") : null;
      if (label === null || fieldValue === null) return null;
      fields.push({ label, value: fieldValue });
    }
    sections.push({ section, fields });
  }
  return sections;
}

export function parseTenantQuotation(value: unknown): TenantQuotation | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const status = str(record, "status");
  const documentType = quotationDocumentTypes.find((type) => type === record.documentType);
  const leadCode = nullableString(record, "leadCode");
  const subtotal = nullableString(record, "subtotal");
  const taxAmount = nullableString(record, "taxAmount");
  const total = nullableString(record, "total");
  const details = parseDetails(record.details);
  const fields = {
    code: str(record, "code"),
    leadName: str(record, "leadName"),
    customerName: str(record, "customerName"),
    customerEmail: str(record, "customerEmail"),
    subject: str(record, "subject"),
    quotationDate: str(record, "quotationDate"),
    expiryDate: str(record, "expiryDate"),
    currency: str(record, "currency"),
    ownerRef: str(record, "ownerRef"),
    ownerName: str(record, "ownerName"),
    createdAt: str(record, "createdAt"),
    updatedAt: str(record, "updatedAt"),
  };
  if (
    Object.values(fields).some((field) => field === null) ||
    (status !== "Draft" && status !== "Sent" && status !== "Accepted" && status !== "Rejected") ||
    !documentType ||
    typeof record.expired !== "boolean" ||
    leadCode === undefined ||
    subtotal === undefined ||
    taxAmount === undefined ||
    total === undefined ||
    !details
  ) {
    return null;
  }
  return {
    ...(fields as { [Key in keyof typeof fields]: string }),
    leadCode,
    documentType,
    subtotal,
    taxAmount,
    total,
    status,
    expired: record.expired,
    details,
  };
}

export function parseQuotationPage(value: unknown): QuotationPage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: TenantQuotation[] = [];
  for (const item of record.items) {
    const parsed = parseTenantQuotation(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  return { total, items };
}
