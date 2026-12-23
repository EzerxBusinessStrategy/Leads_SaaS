import { readQueryValue, readPaging, readPick, readSharedFilters, type Paging } from "./invoicing-input.js";
import { readMultilineText } from "./outreach-input.js";
import { isCalendarDate, readText } from "./tenant-input.js";

export const eWaybillStatuses = ["Active", "Expired", "Cancelled"] as const;
export const transportModes = ["Road", "Rail", "Air", "Ship"] as const;

export type EWaybillStatusFilter = (typeof eWaybillStatuses)[number];
export type TransportMode = (typeof transportModes)[number];

export type EWaybillTransport = {
  transportMode: TransportMode;
  vehicleNumber: string | null;
  transporterName: string;
  transporterId: string | null;
  validUntil: string | null;
  notes: string;
};

export type EWaybillCreateInput = EWaybillTransport & {
  taxInvoiceCode: string;
  ewbNumber: string;
  ewbDate: string;
  distanceKm: number | null;
  fromPlace: string;
  fromPincode: string | null;
  toPlace: string;
  toPincode: string | null;
};

export type EWaybillFilters = {
  search?: string;
  leadCode?: string;
  status?: EWaybillStatusFilter;
  mode?: TransportMode;
  owner?: string;
  from?: string;
  to?: string;
  timezone?: string;
};

const taxInvoiceCodePattern = /^INV-\d{1,12}$/;
const eWaybillCodePattern = /^EW-\d{1,12}$/;
const ewbNumberPattern = /^\d{12}$/;
const vehiclePattern = /^[A-Z0-9]{4,20}$/;
const transporterIdPattern = /^[0-9A-Z]{15}$/;
const pincodePattern = /^[1-9]\d{5}$/;
const separators = /[\s-]/g;

export const isEWaybillCode = (value: string) => eWaybillCodePattern.test(value);
export const isTaxInvoiceCode = (value: string) => taxInvoiceCodePattern.test(value);

function optionalLine(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readText(value, max);
}

/** Reads a value that may be left empty: returns undefined for empty, null when present but not valid. */
function optionalPattern(value: unknown, pattern: RegExp, normalize: (text: string) => string): string | null | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return null;
  const text = normalize(value.trim());
  return pattern.test(text) ? text : null;
}

function optionalDate(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return typeof value === "string" && isCalendarDate(value) ? value : null;
}

function readDistance(value: unknown): number | null | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !/^\d{1,4}$/.test(text.trim())) return null;
  const distance = Number(text);
  return distance >= 1 && distance <= 4000 ? distance : null;
}

/** The fields that can change while an e-way bill is active (vehicle, transporter, validity, notes). */
export function readEWaybillTransport(body: Record<string, unknown>): EWaybillTransport | string {
  let transportMode: TransportMode = "Road";
  if (body.transportMode !== undefined && body.transportMode !== "") {
    const picked = readPick(body.transportMode, transportModes);
    if (!picked) return "Choose Road, Rail, Air or Ship as the transport mode.";
    transportMode = picked;
  }
  const vehicle = optionalPattern(body.vehicleNumber, vehiclePattern, (text) => text.replace(separators, "").toUpperCase());
  if (vehicle === null) return "Enter the vehicle number using 4 to 20 letters and digits.";
  const transporterName = optionalLine(body.transporterName, 160);
  if (transporterName === null) return "Enter a valid transporter name.";
  const transporterId = optionalPattern(body.transporterId, transporterIdPattern, (text) => text.toUpperCase());
  if (transporterId === null) return "The transporter ID must be a 15-character GSTIN.";
  const validUntil = optionalDate(body.validUntil);
  if (validUntil === null) return "Choose a valid valid-until date.";
  const notes = body.notes === undefined || body.notes === null ? "" : readMultilineText(body.notes, 2000);
  if (notes === null) return "Enter valid notes.";
  return {
    transportMode,
    vehicleNumber: vehicle ?? null,
    transporterName,
    transporterId: transporterId ?? null,
    validUntil: validUntil ?? null,
    notes,
  };
}

export function readEWaybillCreate(body: Record<string, unknown>): EWaybillCreateInput | string {
  if (typeof body.taxInvoiceCode !== "string" || !taxInvoiceCodePattern.test(body.taxInvoiceCode)) {
    return "Choose the tax invoice this e-way bill belongs to.";
  }
  const ewbNumber = typeof body.ewbNumber === "string" ? body.ewbNumber.replace(separators, "") : "";
  if (!ewbNumberPattern.test(ewbNumber)) return "The e-way bill number must be 12 digits.";
  if (typeof body.ewbDate !== "string" || !isCalendarDate(body.ewbDate)) return "Choose the e-way bill date.";
  const transport = readEWaybillTransport(body);
  if (typeof transport === "string") return transport;
  if (transport.validUntil && transport.validUntil < body.ewbDate) {
    return "The valid-until date must be on or after the e-way bill date.";
  }
  const distanceKm = readDistance(body.distanceKm);
  if (distanceKm === null) return "Enter the approximate distance as a whole number from 1 to 4000 km.";
  const fromPlace = optionalLine(body.fromPlace, 160);
  const toPlace = optionalLine(body.toPlace, 160);
  if (fromPlace === null || toPlace === null) return "Enter valid places for the consignment.";
  const fromPincode = optionalPattern(body.fromPincode, pincodePattern, (text) => text);
  const toPincode = optionalPattern(body.toPincode, pincodePattern, (text) => text);
  if (fromPincode === null || toPincode === null) return "Enter 6-digit pincodes.";
  return {
    ...transport,
    taxInvoiceCode: body.taxInvoiceCode,
    ewbNumber,
    ewbDate: body.ewbDate,
    distanceKm: distanceKm ?? null,
    fromPlace,
    fromPincode: fromPincode ?? null,
    toPlace,
    toPincode: toPincode ?? null,
  };
}

export function readEWaybillCancel(body: Record<string, unknown>): { reason: string } | string {
  const reason = readText(body.reason, 300);
  return reason ? { reason } : "Enter the reason for cancelling this e-way bill.";
}

export function readEWaybillFilters(query: Record<string, unknown>): EWaybillFilters | string {
  const shared = readSharedFilters(query);
  if (typeof shared === "string") return shared;
  const filters: EWaybillFilters = { ...shared };
  const status = readQueryValue(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = readPick(status, eWaybillStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }
  const mode = readQueryValue(query, "mode");
  if (mode === null) return "Choose a valid transport mode.";
  if (mode !== undefined) {
    const picked = readPick(mode, transportModes);
    if (!picked) return "Choose a valid transport mode.";
    filters.mode = picked;
  }
  const owner = readQueryValue(query, "owner");
  if (owner === null) return "Choose a valid owner.";
  if (owner !== undefined) {
    const text = readText(owner, 254);
    if (!text) return "Choose a valid owner.";
    filters.owner = text;
  }
  return filters;
}

export function readEligibleFilters(query: Record<string, unknown>): { search?: string; leadCode?: string } | string {
  const shared = readSharedFilters({ search: query.search, leadCode: query.leadCode });
  if (typeof shared === "string") return shared;
  return { ...(shared.search ? { search: shared.search } : {}), ...(shared.leadCode ? { leadCode: shared.leadCode } : {}) };
}

export function readEWaybillPaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 100);
}