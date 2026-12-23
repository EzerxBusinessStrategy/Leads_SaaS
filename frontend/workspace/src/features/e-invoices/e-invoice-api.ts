import { tenantApi } from "../workspace/tenant-api";

export type InvoicePaymentStatus = "Paid" | "Partially paid" | "Unpaid";

export type InvoicePaymentState = {
  status: InvoicePaymentStatus;
  paid: string;
  outstanding: string;
  overdue: boolean;
};

export type ApiTaxInvoice = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string | null;
  currency: string;
  subtotal: string;
  taxAmount: string;
  total: string;
  status: "Issued" | "Cancelled";
  notes: string;
  details: Array<{ section: string; fields: Array<{ label: string; value: string }> }>;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  payment: InvoicePaymentState;
  eInvoice: { code: string; status: string } | null;
};

export type ApiEInvoice = {
  code: string;
  status: "Registered" | "Cancelled";
  irn: string | null;
  ackNumber: string | null;
  ackDate: string | null;
  notes: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  customerName: string;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  taxInvoice: { code: string; date: string; dueDate: string | null; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string };
  payment: InvoicePaymentState;
};

export type EInvoiceSummary = {
  registeredCount: number;
  cancelledCount: number;
  paidCount: number;
  awaitingCount: number;
  overdueCount: number;
  registeredValue: string;
  paidValue: string;
  outstandingValue: string;
  currency: string | null;
};

export type EInvoicePage = {
  total: number;
  limit: number;
  offset: number;
  items: ApiEInvoice[];
  summary: EInvoiceSummary;
  filterOptions: { owners: Array<{ ref: string; name: string }> };
};

export type TaxInvoicePage = { total: number; limit: number; offset: number; items: ApiTaxInvoice[] };

export function fetchEInvoices(query: string, signal?: AbortSignal) {
  return tenantApi<EInvoicePage>(`/api/tenant/e-invoices${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function fetchEligibleTaxInvoices(query: string, signal?: AbortSignal) {
  return tenantApi<TaxInvoicePage>(
    `/api/tenant/e-invoices/eligible-tax-invoices${query ? `?${query}` : ""}`,
    signal ? { signal } : {},
  );
}

export function registerEInvoice(values: {
  taxInvoiceCode: string;
  irn?: string;
  ackNumber?: string;
  ackDate?: string;
  notes?: string;
}) {
  return tenantApi<ApiEInvoice>("/api/tenant/e-invoices", { method: "POST", body: values });
}

export function cancelEInvoice(code: string, reason: string) {
  return tenantApi<ApiEInvoice>(`/api/tenant/e-invoices/${encodeURIComponent(code)}/cancel`, {
    method: "POST",
    body: { reason },
  });
}

export function fetchTaxInvoices(query: string, signal?: AbortSignal) {
  return tenantApi<TaxInvoicePage>(`/api/tenant/tax-invoices${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function createTaxInvoice(values: {
  leadCode: string;
  invoiceDate: string;
  dueDate?: string;
  customerName?: string;
  currency?: string;
  subtotal: string;
  taxAmount: string;
  notes?: string;
  details: ApiTaxInvoice["details"];
}) {
  return tenantApi<ApiTaxInvoice>("/api/tenant/tax-invoices", { method: "POST", body: values });
}
