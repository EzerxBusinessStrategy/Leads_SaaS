import { readPaging, type Paging } from "./invoicing-input.js";
import { isCalendarDate, readMoney, readText } from "./tenant-input.js";

export const creditNoteStatuses = ["Issued"] as const;
export type CreditNoteStatus = (typeof creditNoteStatuses)[number];

export type CreditNoteCreateInput = {
  taxInvoiceCode: string;
  creditNoteDate: string;
  amount: string;
  reason: string;
};

export type CreditNoteFilters = {
  search?: string;
  taxInvoiceCode?: string;
  leadCode?: string;
  status?: CreditNoteStatus;
  from?: string;
  to?: string;
};

const creditNoteCodePattern = /^CN-\d{1,12}$/;
const taxInvoiceCodePattern = /^INV-\d{1,12}$/;
const leadCodePattern = /^LD-\d{1,12}$/;

export const isCreditNoteCode = (value: string) => creditNoteCodePattern.test(value);
export const isTaxInvoiceCode = (value: string) => taxInvoiceCodePattern.test(value);

function moneyIsPositive(value: string): boolean {
  const [whole = "0", fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0")) > 0n;
}

export function readCreditNoteCreate(body: Record<string, unknown>): CreditNoteCreateInput | string {
  if (typeof body.taxInvoiceCode !== "string" || !taxInvoiceCodePattern.test(body.taxInvoiceCode)) {
    return "Choose an issued tax invoice for this credit note.";
  }
  if (typeof body.creditNoteDate !== "string" || !isCalendarDate(body.creditNoteDate)) {
    return "Choose a valid credit note date.";
  }
  const amount = readMoney(body.amount);
  if (!amount || !moneyIsPositive(amount)) return "Enter a credit amount greater than zero.";
  const reason = readText(body.reason, 2000);
  if (!reason) return "Enter the reason for this credit note.";
  return {
    taxInvoiceCode: body.taxInvoiceCode,
    creditNoteDate: body.creditNoteDate,
    amount,
    reason,
  };
}

function single(query: Record<string, unknown>, key: string): string | undefined | null {
  const value = query[key];
  if (value === undefined || value === "") return undefined;
  return typeof value === "string" ? value : null;
}

export function readCreditNoteFilters(query: Record<string, unknown>): CreditNoteFilters | string {
  const filters: CreditNoteFilters = {};
  const search = single(query, "search");
  if (search === null) return "Enter valid search text.";
  if (search !== undefined) {
    const text = readText(search, 100);
    if (!text) return "Enter valid search text.";
    filters.search = text;
  }
  const taxInvoiceCode = single(query, "taxInvoiceCode");
  if (taxInvoiceCode === null || (taxInvoiceCode !== undefined && !taxInvoiceCodePattern.test(taxInvoiceCode))) {
    return "Choose a valid tax invoice.";
  }
  if (taxInvoiceCode !== undefined) filters.taxInvoiceCode = taxInvoiceCode;
  const leadCode = single(query, "leadCode");
  if (leadCode === null || (leadCode !== undefined && !leadCodePattern.test(leadCode))) return "Choose a valid lead.";
  if (leadCode !== undefined) filters.leadCode = leadCode;
  const status = single(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    if (status !== "Issued") return "Choose a valid status.";
    filters.status = "Issued";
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

export function readCreditNotePaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 200);
}

export function readEligibleInvoicePaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 50, 200);
}
