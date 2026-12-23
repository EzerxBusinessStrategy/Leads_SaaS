import { tenantApi } from "../workspace/tenant-api";

export type ApiCreditNote = {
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

export type ApiEligibleCreditInvoice = {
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

export type CreditNotePage = { total: number; limit: number; offset: number; items: ApiCreditNote[] };
export type EligibleCreditInvoicePage = {
  total: number;
  limit: number;
  offset: number;
  items: ApiEligibleCreditInvoice[];
};

export function fetchCreditNotes(query: string, signal?: AbortSignal) {
  return tenantApi<CreditNotePage>(`/api/tenant/credit-notes${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function fetchEligibleCreditInvoices(query: string, signal?: AbortSignal) {
  return tenantApi<EligibleCreditInvoicePage>(
    `/api/tenant/credit-notes/eligible-tax-invoices${query ? `?${query}` : ""}`,
    signal ? { signal } : {},
  );
}

export function createCreditNote(values: {
  taxInvoiceCode: string;
  creditNoteDate: string;
  amount: string;
  reason: string;
}) {
  return tenantApi<ApiCreditNote>("/api/tenant/credit-notes", { method: "POST", body: values });
}
