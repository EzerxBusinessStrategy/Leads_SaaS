export const paymentFilterOptions = ["All", "Paid", "Partially paid", "Unpaid", "Overdue"] as const;
export type PaymentFilter = (typeof paymentFilterOptions)[number];
export const statusFilterOptions = ["All", "Registered", "Cancelled"] as const;
export type StatusFilter = (typeof statusFilterOptions)[number];

export type EInvoiceFilterState = {
  search: string;
  status: StatusFilter;
  payment: PaymentFilter;
  owner: string;
  from: string;
  to: string;
};

export const emptyEInvoiceFilters: EInvoiceFilterState = {
  search: "",
  status: "All",
  payment: "All",
  owner: "",
  from: "",
  to: "",
};

export const pageSize = 15;

export function dateRangeError(from: string, to: string): string | null {
  return from && to && from > to ? "The start date must be on or before the end date." : null;
}

/** Builds the query string for GET /e-invoices. Invalid ranges are not sent. */
export function eInvoiceQuery(
  filters: EInvoiceFilterState,
  page: number,
  timezone: string,
  size = pageSize,
): string {
  const params = new URLSearchParams();
  const search = filters.search.trim().replace(/\s+/g, " ");
  if (search) params.set("search", search.slice(0, 100));
  if (filters.status !== "All") params.set("status", filters.status);
  if (filters.payment !== "All") params.set("paymentStatus", filters.payment);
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

export type FilterChip = { key: keyof EInvoiceFilterState; label: string };

export function activeFilterChips(
  filters: EInvoiceFilterState,
  ownerName: (ref: string) => string,
): FilterChip[] {
  const chips: FilterChip[] = [];
  const search = filters.search.trim();
  if (search) chips.push({ key: "search", label: `Search: ${search}` });
  if (filters.payment !== "All") chips.push({ key: "payment", label: `Payment: ${filters.payment}` });
  if (filters.status !== "All") chips.push({ key: "status", label: `Status: ${filters.status}` });
  if (filters.owner) chips.push({ key: "owner", label: `Owner: ${ownerName(filters.owner)}` });
  if (filters.from) chips.push({ key: "from", label: `From ${filters.from}` });
  if (filters.to) chips.push({ key: "to", label: `To ${filters.to}` });
  return chips;
}

export function hasActiveFilters(filters: EInvoiceFilterState): boolean {
  return (Object.keys(emptyEInvoiceFilters) as Array<keyof EInvoiceFilterState>).some(
    (key) => filters[key] !== emptyEInvoiceFilters[key],
  );
}

export function formatInvoiceMoney(amount: string, currency: string | null): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  if (!currency) return new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${amount}`;
  }
}

/** Describes what the derived payment state means for the user. */
export function paymentNote(payment: { status: string; paid: string; outstanding: string; overdue: boolean }): string {
  if (payment.status === "Paid") return "Payment received in full";
  if (payment.status === "Partially paid") return `${payment.overdue ? "Overdue. " : ""}Part payment received`;
  return payment.overdue ? "Overdue. No payment received" : "Awaiting payment";
}
