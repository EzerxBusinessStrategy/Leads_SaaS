import { transportModes, type TransportMode } from "./e-waybill-input.js";
import { nullableString } from "./quotation-records.js";
import { asRecord, count, parseJson, str, type JsonRecord } from "./tenant-records.js";

export type TenantEWaybill = {
  code: string;
  status: "Active" | "Cancelled";
  /** An Active bill whose valid-until date has passed. */
  expired: boolean;
  ewbNumber: string;
  ewbDate: string;
  validUntil: string | null;
  transportMode: TransportMode;
  vehicleNumber: string | null;
  transporterName: string;
  transporterId: string | null;
  distanceKm: number | null;
  fromPlace: string;
  fromPincode: string | null;
  toPlace: string;
  toPincode: string | null;
  notes: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  customerName: string;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  taxInvoice: { code: string; date: string; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string };
};

export type EWaybillSummary = {
  activeCount: number;
  expiredCount: number;
  missingVehicleCount: number;
  cancelledCount: number;
};

export type EWaybillPage = {
  total: number;
  items: TenantEWaybill[];
  summary: EWaybillSummary;
  filterOptions: { owners: Array<{ ref: string; name: string }> };
};

export type EligibleInvoice = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  invoiceDate: string;
  total: string;
  currency: string;
};

export type EligibleInvoicePage = { total: number; items: EligibleInvoice[] };

const textKeys = ["code", "ewbNumber", "ewbDate", "transporterName", "fromPlace", "toPlace", "notes", "customerName", "ownerRef", "ownerName", "createdAt", "updatedAt"] as const;
const nullableKeys = ["validUntil", "vehicleNumber", "transporterId", "fromPincode", "toPincode", "cancelledAt", "cancelReason"] as const;

function allStrings<K extends string>(record: JsonRecord, keys: readonly K[]): Record<K, string> | null {
  const out = {} as Record<K, string>;
  for (const key of keys) {
    const value = str(record, key);
    if (value === null) return null;
    out[key] = value;
  }
  return out;
}

export function parseTenantEWaybill(value: unknown): TenantEWaybill | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const text = allStrings(record, textKeys);
  const invoice = asRecord(record.taxInvoice);
  const invoiceText = invoice ? allStrings(invoice, ["code", "date", "total", "currency"] as const) : null;
  const lead = asRecord(record.lead);
  const leadText = lead ? allStrings(lead, ["code", "name", "organization", "email"] as const) : null;
  const nullable = {} as Record<(typeof nullableKeys)[number], string | null>;
  for (const key of nullableKeys) {
    const field = nullableString(record, key);
    if (field === undefined) return null;
    nullable[key] = field;
  }
  const mode = transportModes.find((item) => item === record.transportMode);
  const status = record.status === "Active" || record.status === "Cancelled" ? record.status : null;
  const distance = record.distanceKm === null ? null : typeof record.distanceKm === "number" && Number.isInteger(record.distanceKm) ? record.distanceKm : undefined;
  if (!text || !invoiceText || !leadText || !mode || !status || distance === undefined || typeof record.expired !== "boolean") {
    return null;
  }
  return {
    ...text,
    ...nullable,
    status,
    expired: record.expired,
    transportMode: mode,
    distanceKm: distance,
    taxInvoice: invoiceText,
    lead: leadText,
  };
}

function parseSummary(value: unknown): EWaybillSummary | null {
  const record = asRecord(value);
  if (!record) return null;
  const activeCount = count(record, "activeCount");
  const expiredCount = count(record, "expiredCount");
  const missingVehicleCount = count(record, "missingVehicleCount");
  const cancelledCount = count(record, "cancelledCount");
  if (activeCount === null || expiredCount === null || missingVehicleCount === null || cancelledCount === null) return null;
  return { activeCount, expiredCount, missingVehicleCount, cancelledCount };
}

export function parseEWaybillPage(value: unknown): EWaybillPage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  const summary = parseSummary(record.summary);
  const options = asRecord(record.filterOptions);
  if (total === null || !summary || !options || !Array.isArray(options.owners)) return null;
  const items: TenantEWaybill[] = [];
  for (const item of record.items) {
    const parsed = parseTenantEWaybill(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  const owners: Array<{ ref: string; name: string }> = [];
  for (const owner of options.owners) {
    const ownerRecord = asRecord(owner);
    const ref = ownerRecord ? str(ownerRecord, "ref") : null;
    const name = ownerRecord ? str(ownerRecord, "name") : null;
    if (ref === null || name === null) return null;
    owners.push({ ref, name });
  }
  return { total, items, summary, filterOptions: { owners } };
}

export function parseEligibleInvoicePage(value: unknown): EligibleInvoicePage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: EligibleInvoice[] = [];
  for (const item of record.items) {
    const itemRecord = asRecord(item);
    const fields = itemRecord
      ? allStrings(itemRecord, ["code", "leadCode", "leadName", "leadOrganization", "leadEmail", "customerName", "invoiceDate", "total", "currency"] as const)
      : null;
    if (!fields) return null;
    items.push(fields);
  }
  return { total, items };
}