import { outreachStatuses, type OutreachDefaults, type OutreachDocument, type OutreachStatus } from "./outreach-input.js";
import { nullableString } from "./quotation-records.js";
import { asRecord, count, parseJson, str, type JsonRecord } from "./tenant-records.js";

export type TenantOutreach = {
  code: string;
  leadCode: string | null;
  leadName: string;
  date: string;
  subject: string;
  salutation: string;
  recipientName: string;
  organization: string;
  email: string;
  mobile: string;
  contactPerson: string;
  message: string;
  signature: string;
  sectionHeading: string;
  priceLabel: string;
  priceSuffix: string;
  currency: string;
  amount: string | null;
  includesHeading: string;
  includesItems: string;
  internalNotes: string;
  documents: OutreachDocument[];
  status: OutreachStatus;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type OutreachPage = { total: number; items: TenantOutreach[] };

export type TenantOutreachSettings = {
  headerImage: string;
  footerImage: string;
  /** Only the keys the company saved; the workspace fills the rest with neutral defaults. */
  defaults: Partial<OutreachDefaults>;
  documents: OutreachDocument[];
  updatedAt: string | null;
};

function parseDocuments(value: unknown): OutreachDocument[] | null {
  if (!Array.isArray(value)) return null;
  const documents: OutreachDocument[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const id = record ? str(record, "id") : null;
    const label = record ? str(record, "label") : null;
    const description = record ? str(record, "description") : null;
    const url = record ? str(record, "url") : null;
    if (id === null || label === null || description === null || url === null) return null;
    documents.push({ id, label, description, url });
  }
  return documents;
}

const textKeys = [
  "code",
  "leadName",
  "date",
  "subject",
  "salutation",
  "recipientName",
  "organization",
  "email",
  "mobile",
  "contactPerson",
  "message",
  "signature",
  "sectionHeading",
  "priceLabel",
  "priceSuffix",
  "currency",
  "includesHeading",
  "includesItems",
  "internalNotes",
  "ownerRef",
  "ownerName",
  "createdAt",
  "updatedAt",
] as const;

export function parseTenantOutreach(value: unknown): TenantOutreach | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const status = outreachStatuses.find((item) => item === record.status);
  const leadCode = nullableString(record, "leadCode");
  const amount = nullableString(record, "amount");
  const documents = parseDocuments(record.documents);
  const text: Partial<Record<(typeof textKeys)[number], string>> = {};
  for (const key of textKeys) {
    const field = str(record, key);
    if (field === null) return null;
    text[key] = field;
  }
  if (!status || leadCode === undefined || amount === undefined || !documents) return null;
  return {
    ...(text as { [Key in (typeof textKeys)[number]]: string }),
    leadCode,
    amount,
    documents,
    status,
  };
}

export function parseOutreachPage(value: unknown): OutreachPage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: TenantOutreach[] = [];
  for (const item of record.items) {
    const parsed = parseTenantOutreach(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  return { total, items };
}

const defaultKeys = [
  "signature",
  "sectionHeading",
  "priceLabel",
  "priceSuffix",
  "currency",
  "amount",
  "includesHeading",
  "includesItems",
] as const;

function parseDefaults(record: JsonRecord): Partial<OutreachDefaults> | null {
  const stored = asRecord(record.defaults);
  if (!stored) return null;
  const defaults: Partial<OutreachDefaults> = {};
  for (const key of defaultKeys) {
    const field = stored[key];
    if (field === undefined) continue;
    if (typeof field !== "string") return null;
    defaults[key] = field;
  }
  return defaults;
}

export function parseOutreachSettings(value: unknown): TenantOutreachSettings | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const headerImage = str(record, "headerImage");
  const footerImage = str(record, "footerImage");
  const defaults = parseDefaults(record);
  const documents = parseDocuments(record.documents);
  const updatedAt = nullableString(record, "updatedAt");
  if (headerImage === null || footerImage === null || !defaults || !documents || updatedAt === undefined) return null;
  return { headerImage, footerImage, defaults, documents, updatedAt };
}