import { tenantApi } from "../workspace/tenant-api";

export type ChallanStatus = "Created" | "Cancelled";

export type ChallanItem = {
  /** The invoice's "Item N" this row dispatches; null for a free-form row. */
  invoiceLine: number | null;
  orderMemoNumber: string;
  date: string;
  quantity: string;
  unit: string;
  name: string;
  deviceNumber: string;
  manufacturingDate: string;
  warrantyPeriod: string;
  hsnCode: string;
};

export type ApiChallan = {
  code: string;
  status: ChallanStatus;
  challanDate: string;
  customerName: string;
  billingAddress: string;
  shippingAddress: string;
  contactPerson: string;
  contactMobile: string;
  dispatchedThrough: string;
  destination: string;
  trackingNumber: string;
  sender: { name: string; businessType: string; address: string; phone: string };
  items: ChallanItem[];
  signatory: { name: string; title: string; stamp: string };
  notes: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  taxInvoice: { code: string; date: string; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string; phone: string };
};

export type ChallanPage = {
  total: number;
  limit: number;
  offset: number;
  items: ApiChallan[];
  summary: { createdCount: number; cancelledCount: number };
  filterOptions: { owners: Array<{ ref: string; name: string }> };
};

export type EligibleChallanInvoice = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  invoiceDate: string;
  total: string;
  currency: string;
  challanCount: number;
  fullyDispatched: boolean;
};

export type EligibleChallanPage = { total: number; limit: number; offset: number; items: EligibleChallanInvoice[] };

export type PrefillLine = {
  line: number;
  name: string;
  description: string;
  hsnCode: string;
  unit: string;
  quantity: string | null;
  quantityText: string;
  dispatched: string;
  remaining: string | null;
};

export type ChallanPrefill = {
  invoice: { code: string; date: string; dueDate: string | null; status: string; customerName: string; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string; phone: string; address: string };
  details: {
    billingAddress: string;
    shippingAddress: string;
    contactPerson: string;
    contactMobile: string;
    orderNumber: string;
    orderDate: string;
    dispatchedThrough: string;
    destination: string;
    trackingNumber: string;
    deviceSerial: string;
    warrantyTill: string;
    senderName: string;
    senderAddress: string;
    senderPhone: string;
    signatoryName: string;
    signatoryTitle: string;
  };
  lines: PrefillLine[];
  challans: Array<{ code: string; status: ChallanStatus; date: string }>;
};

export type ChallanCreateValues = {
  taxInvoiceCode: string;
  challanDate: string;
  billingAddress: string;
  shippingAddress: string;
  contactPerson: string;
  contactMobile: string;
  dispatchedThrough: string;
  destination: string;
  trackingNumber: string;
  senderName: string;
  senderBusinessType: string;
  senderAddress: string;
  senderPhone: string;
  items: ChallanItem[];
  signatoryName: string;
  signatoryTitle: string;
  signatureStamp: string;
  notes: string;
};

const withQuery = (path: string, query: string) => (query ? `${path}?${query}` : path);

export function fetchChallans(query: string, signal?: AbortSignal) {
  return tenantApi<ChallanPage>(withQuery("/api/tenant/delivery-challans", query), signal ? { signal } : {});
}

export function fetchEligibleChallanInvoices(query: string, signal?: AbortSignal) {
  return tenantApi<EligibleChallanPage>(
    withQuery("/api/tenant/delivery-challans/eligible-tax-invoices", query),
    signal ? { signal } : {},
  );
}

export function fetchChallanPrefill(invoiceCode: string, signal?: AbortSignal) {
  return tenantApi<ChallanPrefill>(
    `/api/tenant/delivery-challans/prefill/${encodeURIComponent(invoiceCode)}`,
    signal ? { signal } : {},
  );
}

export function createChallan(values: ChallanCreateValues) {
  return tenantApi<ApiChallan>("/api/tenant/delivery-challans", { method: "POST", body: values });
}

export function cancelChallan(code: string, reason: string) {
  return tenantApi<ApiChallan>(`/api/tenant/delivery-challans/${encodeURIComponent(code)}/cancel`, {
    method: "POST",
    body: { reason },
  });
}