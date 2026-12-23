import { dateRangeError, pageSize } from "../e-invoices/e-invoice-filters";
import type { ApiEWaybill, TransportMode } from "./e-waybill-api";

export const statusFilterOptions = ["All", "Active", "Expired", "Cancelled"] as const;
export type StatusFilter = (typeof statusFilterOptions)[number];
export const modeFilterOptions = ["All", "Road", "Rail", "Air", "Ship"] as const;
export type ModeFilter = (typeof modeFilterOptions)[number];
export const transportModes: readonly TransportMode[] = ["Road", "Rail", "Air", "Ship"];

export type EWaybillFilterState = {
  search: string;
  status: StatusFilter;
  mode: ModeFilter;
  owner: string;
  from: string;
  to: string;
};

export const emptyEWaybillFilters: EWaybillFilterState = {
  search: "",
  status: "All",
  mode: "All",
  owner: "",
  from: "",
  to: "",
};

export { dateRangeError, pageSize };

/** Builds the query string for GET /e-waybills. Invalid ranges are not sent. */
export function eWaybillQuery(
  filters: EWaybillFilterState,
  page: number,
  timezone: string,
  size = pageSize,
): string {
  const params = new URLSearchParams();
  const search = filters.search.trim().replace(/\s+/g, " ");
  if (search) params.set("search", search.slice(0, 100));
  if (filters.status !== "All") params.set("status", filters.status);
  if (filters.mode !== "All") params.set("mode", filters.mode);
  if (filters.owner) params.set("owner", filters.owner);
  if (!dateRangeError(filters.from, filters.to)) {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  }
  if (timezone) params.set("timezone", timezone);
  params.set("limit", String(size));
  params.set("offset", String(Math.max(0, page) * size));
  return params.toString();
}

export type FilterChip = { key: keyof EWaybillFilterState; label: string };

export function activeFilterChips(filters: EWaybillFilterState, ownerName: (ref: string) => string): FilterChip[] {
  const chips: FilterChip[] = [];
  const search = filters.search.trim();
  if (search) chips.push({ key: "search", label: `Search: ${search}` });
  if (filters.status !== "All") chips.push({ key: "status", label: `Status: ${filters.status}` });
  if (filters.mode !== "All") chips.push({ key: "mode", label: `Mode: ${filters.mode}` });
  if (filters.owner) chips.push({ key: "owner", label: `Owner: ${ownerName(filters.owner)}` });
  if (filters.from) chips.push({ key: "from", label: `From ${filters.from}` });
  if (filters.to) chips.push({ key: "to", label: `To ${filters.to}` });
  return chips;
}

export function hasActiveFilters(filters: EWaybillFilterState): boolean {
  return (Object.keys(emptyEWaybillFilters) as Array<keyof EWaybillFilterState>).some(
    (key) => filters[key] !== emptyEWaybillFilters[key],
  );
}

/** What the badge shows for a bill: cancelled and expired take precedence over active. */
export function displayStatus(bill: Pick<ApiEWaybill, "status" | "expired">): "Active" | "Expired" | "Cancelled" {
  if (bill.status === "Cancelled") return "Cancelled";
  return bill.expired ? "Expired" : "Active";
}

const ewbNumberPattern = /^\d{12}$/;
const vehiclePattern = /^[A-Z0-9]{4,20}$/;
const transporterIdPattern = /^[0-9A-Z]{15}$/;
const pincodePattern = /^[1-9]\d{5}$/;

/** Groups a 12-digit number for display: 1234 5678 9012. */
export function formatEwbNumber(value: string): string {
  return ewbNumberPattern.test(value) ? value.replace(/(\d{4})(?=\d)/g, "$1 ") : value;
}

export type TransportFields = {
  vehicleNumber: string;
  transporterId: string;
  validUntil: string;
  ewbDate?: string;
};

/** Client-side checks that mirror the API so mistakes are caught before the request. */
export function transportError(fields: TransportFields): string | null {
  const vehicle = fields.vehicleNumber.replace(/[\s-]/g, "").toUpperCase();
  if (vehicle && !vehiclePattern.test(vehicle)) return "Enter the vehicle number using 4 to 20 letters and digits.";
  const transporterId = fields.transporterId.trim().toUpperCase();
  if (transporterId && !transporterIdPattern.test(transporterId)) return "The transporter ID must be a 15-character GSTIN.";
  if (fields.ewbDate && fields.validUntil && fields.validUntil < fields.ewbDate) {
    return "The valid-until date must be on or after the e-way bill date.";
  }
  return null;
}

export function ewbNumberError(value: string): string | null {
  return ewbNumberPattern.test(value.replace(/[\s-]/g, "")) ? null : "The e-way bill number must be 12 digits.";
}

export function pincodeError(value: string): string | null {
  return !value.trim() || pincodePattern.test(value.trim()) ? null : "Enter 6-digit pincodes.";
}

export function distanceError(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  const distance = /^\d{1,4}$/.test(text) ? Number(text) : 0;
  return distance >= 1 && distance <= 4000 ? null : "Enter the approximate distance as a whole number from 1 to 4000 km.";
}