export type LeadFollowUp = { action: string; date: string };

export const leadDirections = ["Inbound", "Outbound"] as const;
export type LeadDirection = (typeof leadDirections)[number];

export type LeadCreateInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  organization: string;
  purpose: string;
  requestFor: string;
  address: string;
  countryIso: string;
  origin: string;
  leadDirection: LeadDirection;
  amount: string;
};

export type LeadPatchInput = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  organization?: string;
  purpose?: string;
  requestFor?: string;
  address?: string;
  countryIso?: string;
  origin?: string;
  leadDirection?: LeadDirection;
  status?: string;
  amount?: string;
  followUp?: LeadFollowUp | null;
  deleted?: boolean;
  journeyArchived?: boolean;
};

export type PaymentCreateInput = {
  name: string;
  detail: string;
  amount: string;
  leadCode: string | null;
  taxInvoiceCode: string | null;
};

export const paymentStatuses = ["Draft", "Pending", "Received", "Overdue", "Cancelled"] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];
export type PaymentPatchInput = { status: PaymentStatus };

export type DashboardFilters = {
  from?: string;
  to?: string;
  owner?: string;
  status?: string;
  source?: string;
  minAmount?: string;
  maxAmount?: string;
  timezone?: string;
};

const controlCharacters = /\p{Cc}/u;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const moneyPattern = /^\d{1,12}(\.\d{1,2})?$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const leadCodePattern = /^LD-\d{1,12}$/;
const taxInvoiceCodePattern = /^INV-\d{1,12}$/;
const timezonePattern = /^[A-Za-z0-9_+\-/]{1,64}$/;

const leadDetailLimits = {
  firstName: 100,
  lastName: 100,
  email: 254,
  phone: 40,
  organization: 160,
  purpose: 200,
  requestFor: 200,
  address: 300,
  origin: 60,
} as const;
type LeadDetailKey = keyof typeof leadDetailLimits;
const leadDetailKeys = Object.keys(leadDetailLimits) as LeadDetailKey[];
const leadPatchKeys = new Set<string>([
  ...leadDetailKeys,
  "countryIso",
  "leadDirection",
  "status",
  "amount",
  "followUp",
  "deleted",
  "journeyArchived",
]);

const fieldLabels: Record<LeadDetailKey | "countryIso" | "status", string> = {
  firstName: "first name",
  lastName: "last name",
  email: "email",
  phone: "phone",
  organization: "organization",
  purpose: "purpose",
  requestFor: "request for",
  address: "address",
  origin: "origin",
  countryIso: "country code",
  status: "status",
};

export function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > max || controlCharacters.test(trimmed)) return null;
  return trimmed;
}

export function readMoney(value: unknown): string | null {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !moneyPattern.test(text.trim())) return null;
  return text.trim();
}

export function isCalendarDate(value: string): boolean {
  if (!datePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function readCountry(value: unknown): string | null {
  const text = readText(value, 2);
  return text && /^[A-Za-z]{2}$/.test(text) ? text.toUpperCase() : null;
}

function readLeadDirection(value: unknown): LeadDirection | null {
  return value === "Inbound" || value === "Outbound" ? value : null;
}

function readLeadDetail(key: LeadDetailKey, value: unknown): string | null {
  const text = readText(value, leadDetailLimits[key]);
  if (text === null) return null;
  if (key === "email" && text && !emailPattern.test(text)) return null;
  if (key === "origin" && !text) return null;
  return text;
}

export function readLeadCreate(body: Record<string, unknown>): LeadCreateInput | string {
  const draft: Record<string, string> = {};
  for (const key of leadDetailKeys) {
    const raw = body[key];
    const fallback = key === "origin" ? "Manual entry" : "";
    const value = raw === undefined ? fallback : readLeadDetail(key, raw);
    if (value === null) return `Enter a valid ${fieldLabels[key]}.`;
    draft[key] = value;
  }
  const country = body.countryIso === undefined ? "IN" : readCountry(body.countryIso);
  if (!country) return "Enter a valid country code.";
  const amount = body.amount === undefined || body.amount === "" ? "0" : readMoney(body.amount);
  if (!amount) return "Enter a valid lead value.";
  if (!draft.firstName && !draft.lastName && !draft.organization) {
    return "Enter a name or organization for this lead.";
  }
  const leadDirection =
    body.leadDirection === undefined ? "Inbound" : readLeadDirection(body.leadDirection);
  if (!leadDirection) return "Choose inbound or outbound.";
  return {
    firstName: draft.firstName ?? "",
    lastName: draft.lastName ?? "",
    email: draft.email ?? "",
    phone: draft.phone ?? "",
    organization: draft.organization ?? "",
    purpose: draft.purpose ?? "",
    requestFor: draft.requestFor ?? "",
    address: draft.address ?? "",
    countryIso: country,
    origin: draft.origin ?? "Manual entry",
    leadDirection,
    amount,
  };
}

export function readLeadPatch(body: Record<string, unknown>): LeadPatchInput | string {
  const unknownKey = Object.keys(body).find((key) => !leadPatchKeys.has(key));
  if (unknownKey) return "This lead field cannot be changed.";
  const patch: LeadPatchInput = {};
  for (const key of leadDetailKeys) {
    if (!(key in body)) continue;
    const value = readLeadDetail(key, body[key]);
    if (value === null) return `Enter a valid ${fieldLabels[key]}.`;
    patch[key] = value;
  }
  if ("countryIso" in body) {
    const country = readCountry(body.countryIso);
    if (!country) return "Enter a valid country code.";
    patch.countryIso = country;
  }
  if ("leadDirection" in body) {
    const leadDirection = readLeadDirection(body.leadDirection);
    if (!leadDirection) return "Choose inbound or outbound.";
    patch.leadDirection = leadDirection;
  }
  if ("status" in body) {
    const status = readText(body.status, 60);
    if (!status) return "Enter a valid status.";
    patch.status = status;
  }
  if ("amount" in body) {
    const amount = body.amount === "" ? "0" : readMoney(body.amount);
    if (!amount) return "Enter a valid lead value.";
    patch.amount = amount;
  }
  if ("followUp" in body) {
    if (body.followUp === null) {
      patch.followUp = null;
    } else if (typeof body.followUp === "object" && !Array.isArray(body.followUp)) {
      const { action, date } = body.followUp as Record<string, unknown>;
      const cleanAction = readText(action, 150);
      if (!cleanAction) return "Enter the follow-up action.";
      if (typeof date !== "string" || !isCalendarDate(date)) return "Choose a valid follow-up date.";
      patch.followUp = { action: cleanAction, date };
    } else {
      return "Choose a valid follow-up.";
    }
  }
  if ("deleted" in body) {
    if (typeof body.deleted !== "boolean") return "Choose a valid recycle state.";
    patch.deleted = body.deleted;
  }
  if ("journeyArchived" in body) {
    if (body.journeyArchived !== true) return "Choose a valid journey state.";
    patch.journeyArchived = true;
  }
  if (Object.keys(patch).length === 0) return "Provide at least one change.";
  return patch;
}

export function readPaymentCreate(body: Record<string, unknown>): PaymentCreateInput | string {
  const name = readText(body.name, 160);
  if (!name) return "Enter a payment name.";
  const detail = body.detail === undefined ? "" : readText(body.detail, 300);
  if (detail === null) return "Enter valid payment details.";
  const amount = body.amount === undefined || body.amount === "" ? "0" : readMoney(body.amount);
  if (!amount) return "Enter a valid payment amount.";
  let leadCode: string | null = null;
  if (body.leadCode !== undefined && body.leadCode !== null && body.leadCode !== "") {
    if (typeof body.leadCode !== "string" || !leadCodePattern.test(body.leadCode)) {
      return "Choose a valid related lead.";
    }
    leadCode = body.leadCode;
  }
  let taxInvoiceCode: string | null = null;
  if (body.taxInvoiceCode !== undefined && body.taxInvoiceCode !== null && body.taxInvoiceCode !== "") {
    if (typeof body.taxInvoiceCode !== "string" || !taxInvoiceCodePattern.test(body.taxInvoiceCode)) {
      return "Choose a valid tax invoice.";
    }
    taxInvoiceCode = body.taxInvoiceCode;
  }
  return { name, detail, amount, leadCode, taxInvoiceCode };
}

export function readPaymentPatch(body: Record<string, unknown>): PaymentPatchInput | string {
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== "status") return "Only the payment status can be changed.";
  const status = paymentStatuses.find((item) => item === body.status);
  return status ? { status } : "Choose a valid payment status.";
}

export function readDashboardFilters(query: Record<string, unknown>): DashboardFilters | string {
  const filters: DashboardFilters = {};
  for (const key of ["from", "to"] as const) {
    const value = query[key];
    if (value === undefined || value === "") continue;
    if (typeof value !== "string" || !isCalendarDate(value)) return "Choose a valid date range.";
    filters[key] = value;
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    return "The start date must be on or before the end date.";
  }
  for (const [key, max] of [
    ["owner", 254],
    ["status", 60],
    ["source", 60],
  ] as const) {
    const value = query[key];
    if (value === undefined || value === "") continue;
    const text = readText(value, max);
    if (!text) return "Choose a valid filter.";
    filters[key] = text;
  }
  for (const key of ["minAmount", "maxAmount"] as const) {
    const value = query[key];
    if (value === undefined || value === "") continue;
    const amount = readMoney(value);
    if (!amount) return "Enter a valid lead value range.";
    filters[key] = amount;
  }
  if (filters.minAmount && filters.maxAmount && Number(filters.minAmount) > Number(filters.maxAmount)) {
    return "The minimum value must not exceed the maximum value.";
  }
  const timezone = query.timezone;
  if (timezone !== undefined && timezone !== "") {
    if (typeof timezone !== "string" || !timezonePattern.test(timezone)) return "Choose a valid time zone.";
    filters.timezone = timezone;
  }
  return filters;
}
