import { readPaging, type Paging } from "./invoicing-input.js";
import { currencyPattern, emailPattern, leadCodePattern, pick } from "./quotation-input.js";
import { isCalendarDate, readMoney, readText } from "./tenant-input.js";

export const outreachStatuses = ["Draft", "Email draft opened", "Sent"] as const;
/** Statuses a save may set; Sent is only reachable through the explicit status change. */
export const outreachSaveStatuses = ["Draft", "Email draft opened"] as const;

export type OutreachStatus = (typeof outreachStatuses)[number];
export type OutreachSaveStatus = (typeof outreachSaveStatuses)[number];

export type OutreachDocument = { id: string; label: string; description: string; url: string };

export type OutreachInput = {
  leadCode: string;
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
  status?: OutreachSaveStatus;
};

export type OutreachFilters = {
  search?: string;
  leadCode?: string;
  status?: OutreachStatus;
  from?: string;
  to?: string;
};

export type OutreachDefaults = {
  signature: string;
  sectionHeading: string;
  priceLabel: string;
  priceSuffix: string;
  currency: string;
  amount: string;
  includesHeading: string;
  includesItems: string;
};

export type OutreachSettingsPatch = {
  headerImage?: string;
  footerImage?: string;
  defaults?: OutreachDefaults;
  documents?: OutreachDocument[];
};

const outreachCodePattern = /^OUT-\d{1,12}$/;
const maximumAmount = 1_000_000_000_000;
const maximumDocuments = 20;
const maximumLibraryDocuments = 50;
// Control characters are refused, except the line breaks and tabs a multi-line message needs.
const allowedWhitespace = /[\t\n]/g;
const controlCharacters = /\p{Cc}/u;
const imagePattern = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const maximumImageLength = 280_000;

export const isOutreachCode = (value: string) => outreachCodePattern.test(value);

/** Single-line text: trimmed, bounded, no control characters. Empty is allowed. */
function line(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readText(value, max);
}

/** Multi-line text: line endings normalized, bounded, no control characters other than line breaks. */
function block(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (normalized.length > max || controlCharacters.test(normalized.replace(allowedWhitespace, ""))) return null;
  return normalized;
}

/** Multi-line text shared with other modules (notes): line endings normalized, bounded, control characters refused. */
export const readMultilineText = block;

function readDocument(value: unknown): OutreachDocument | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { id, label, description, url } = value as Record<string, unknown>;
  const cleanId = readText(id, 80);
  const cleanLabel = readText(label, 120);
  const cleanDescription = line(description, 400);
  const cleanUrl = readText(url, 2048);
  if (!cleanId || !cleanLabel || cleanDescription === null || !cleanUrl) return null;
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return { id: cleanId, label: cleanLabel, description: cleanDescription, url: parsed.toString() };
  } catch {
    return null;
  }
}

function readDocuments(value: unknown, max: number): OutreachDocument[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) return null;
  const documents: OutreachDocument[] = [];
  for (const item of value) {
    const document = readDocument(item);
    if (!document || documents.some((existing) => existing.id === document.id)) return null;
    documents.push(document);
  }
  return documents;
}

function readOptionalAmount(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  const amount = readMoney(value);
  if (!amount || Number(amount) >= maximumAmount) return undefined;
  return amount;
}

function readCurrency(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return "INR";
  const text = readText(value, 3);
  return text && currencyPattern.test(text) ? text.toUpperCase() : null;
}

export function readOutreachInput(body: Record<string, unknown>): OutreachInput | string {
  if (typeof body.leadCode !== "string" || !leadCodePattern.test(body.leadCode)) {
    return "Choose a lead. Create the lead first.";
  }
  const leadCode = body.leadCode;
  if (typeof body.date !== "string" || !isCalendarDate(body.date)) return "Choose a valid outreach date.";
  const recipientName = line(body.recipientName, 160);
  if (recipientName === null) return "Enter a valid customer or contact name.";
  if (!recipientName) return "Enter the customer or contact name.";
  const email = line(body.email, 254);
  if (email === null || (email && !emailPattern.test(email))) return "Enter a valid email address.";
  const subject = line(body.subject, 200);
  if (subject === null) return "Enter a valid email subject.";
  const salutation = line(body.salutation, 80);
  if (salutation === null) return "Enter a valid salutation.";
  const organization = line(body.organization, 180);
  if (organization === null) return "Enter a valid organization.";
  const mobile = line(body.mobile, 40);
  if (mobile === null) return "Enter a valid mobile number.";
  const contactPerson = line(body.contactPerson, 160);
  if (contactPerson === null) return "Enter a valid contact person.";
  const message = block(body.message, 5000);
  if (message === null) return "The message is too long or contains unsupported characters.";
  const signature = block(body.signature, 1000);
  if (signature === null) return "The signature is too long or contains unsupported characters.";
  const sectionHeading = line(body.sectionHeading, 160);
  const priceLabel = line(body.priceLabel, 120);
  const priceSuffix = line(body.priceSuffix, 80);
  const includesHeading = line(body.includesHeading, 160);
  if (sectionHeading === null || priceLabel === null || priceSuffix === null || includesHeading === null) {
    return "The commercial details are not valid.";
  }
  const includesItems = block(body.includesItems, 2000);
  if (includesItems === null) return "The included items are too long or contain unsupported characters.";
  const internalNotes = block(body.internalNotes, 2000);
  if (internalNotes === null) return "The internal notes are too long or contain unsupported characters.";
  const currency = readCurrency(body.currency);
  if (!currency) return "Enter a valid three-letter currency code.";
  const amount = readOptionalAmount(body.amount);
  if (amount === undefined) return "Enter the amount as a number with up to two decimals.";
  const documents = readDocuments(body.documents, maximumDocuments);
  if (!documents) return "The attached documents are not valid.";
  let status: OutreachSaveStatus | undefined;
  if (body.status !== undefined && body.status !== "") {
    const picked = pick(body.status, outreachSaveStatuses);
    if (!picked) return "Choose Draft or Email draft opened.";
    status = picked;
  }
  return {
    leadCode,
    date: body.date,
    subject,
    salutation,
    recipientName,
    organization,
    email,
    mobile,
    contactPerson,
    message,
    signature,
    sectionHeading,
    priceLabel,
    priceSuffix,
    currency,
    amount,
    includesHeading,
    includesItems,
    internalNotes,
    documents,
    ...(status ? { status } : {}),
  };
}

export function readOutreachStatusChange(body: Record<string, unknown>): { status: "Sent" } | string {
  return body.status === "Sent" ? { status: "Sent" } : "Choose Sent.";
}

function single(query: Record<string, unknown>, key: string): string | undefined | null {
  const value = query[key];
  if (value === undefined || value === "") return undefined;
  return typeof value === "string" ? value : null;
}

export function readOutreachFilters(query: Record<string, unknown>): OutreachFilters | string {
  const filters: OutreachFilters = {};
  const search = single(query, "search");
  if (search === null) return "Enter valid search text.";
  if (search !== undefined) {
    const text = readText(search, 100);
    if (!text) return "Enter valid search text.";
    filters.search = text;
  }
  const leadCode = single(query, "leadCode");
  if (leadCode === null || (leadCode !== undefined && !leadCodePattern.test(leadCode))) return "Choose a valid lead.";
  if (leadCode !== undefined) filters.leadCode = leadCode;
  const status = single(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = pick(status, outreachStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }
  for (const key of ["from", "to"] as const) {
    const value = single(query, key);
    if (value === null || (value !== undefined && !isCalendarDate(value))) return "Choose a valid date range.";
    if (value !== undefined) filters[key] = value;
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    return "The start date must be on or before the end date.";
  }
  return filters;
}

export function readOutreachPaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 200);
}

function readDefaults(value: unknown): OutreachDefaults | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const signature = block(source.signature, 1000);
  const sectionHeading = line(source.sectionHeading, 160);
  const priceLabel = line(source.priceLabel, 120);
  const priceSuffix = line(source.priceSuffix, 80);
  const includesHeading = line(source.includesHeading, 160);
  const includesItems = block(source.includesItems, 2000);
  const currency = readCurrency(source.currency);
  const amount = readOptionalAmount(source.amount);
  if (
    signature === null ||
    sectionHeading === null ||
    priceLabel === null ||
    priceSuffix === null ||
    includesHeading === null ||
    includesItems === null ||
    !currency ||
    amount === undefined
  ) {
    return null;
  }
  return {
    signature,
    sectionHeading,
    priceLabel,
    priceSuffix,
    currency,
    amount: amount ?? "",
    includesHeading,
    includesItems,
  };
}

function readImage(value: unknown): string | null {
  if (value === "") return "";
  if (typeof value !== "string" || value.length > maximumImageLength || !imagePattern.test(value)) return null;
  return value;
}

/** Reads a partial settings update: only the keys that are present are changed. */
export function readOutreachSettingsPatch(body: Record<string, unknown>): OutreachSettingsPatch | string {
  const patch: OutreachSettingsPatch = {};
  if (body.headerImage !== undefined) {
    const image = readImage(body.headerImage);
    if (image === null) return "Choose a PNG, JPEG or WebP image of a smaller size for the header.";
    patch.headerImage = image;
  }
  if (body.footerImage !== undefined) {
    const image = readImage(body.footerImage);
    if (image === null) return "Choose a PNG, JPEG or WebP image of a smaller size for the footer.";
    patch.footerImage = image;
  }
  if (body.defaults !== undefined) {
    const defaults = readDefaults(body.defaults);
    if (!defaults) return "The default commercial details are not valid.";
    patch.defaults = defaults;
  }
  if (body.documents !== undefined) {
    const documents = readDocuments(body.documents, maximumLibraryDocuments);
    if (!documents) return "The attachment library is not valid.";
    patch.documents = documents;
  }
  if (Object.keys(patch).length === 0) return "Nothing to save.";
  return patch;
}