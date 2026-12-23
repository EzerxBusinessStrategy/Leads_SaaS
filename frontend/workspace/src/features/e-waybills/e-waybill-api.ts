import { tenantApi } from "../workspace/tenant-api";

export type TransportMode = "Road" | "Rail" | "Air" | "Ship";

export type ApiEWaybill = {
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
  limit: number;
  offset: number;
  items: ApiEWaybill[];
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

export type EligibleInvoicePage = { total: number; limit: number; offset: number; items: EligibleInvoice[] };

export type EWaybillTransportValues = {
  transportMode: TransportMode;
  vehicleNumber: string;
  transporterName: string;
  transporterId: string;
  validUntil: string;
  notes: string;
};

export type EWaybillCreateValues = EWaybillTransportValues & {
  taxInvoiceCode: string;
  ewbNumber: string;
  ewbDate: string;
  distanceKm: string;
  fromPlace: string;
  fromPincode: string;
  toPlace: string;
  toPincode: string;
};

export function fetchEWaybills(query: string, signal?: AbortSignal) {
  return tenantApi<EWaybillPage>(`/api/tenant/e-waybills${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function fetchEligibleInvoices(query: string, signal?: AbortSignal) {
  return tenantApi<EligibleInvoicePage>(
    `/api/tenant/e-waybills/eligible-tax-invoices${query ? `?${query}` : ""}`,
    signal ? { signal } : {},
  );
}

export function registerEWaybill(values: EWaybillCreateValues) {
  return tenantApi<ApiEWaybill>("/api/tenant/e-waybills", { method: "POST", body: values });
}

export function updateEWaybillTransport(code: string, values: EWaybillTransportValues) {
  return tenantApi<ApiEWaybill>(`/api/tenant/e-waybills/${encodeURIComponent(code)}`, { method: "PATCH", body: values });
}

export function cancelEWaybill(code: string, reason: string) {
  return tenantApi<ApiEWaybill>(`/api/tenant/e-waybills/${encodeURIComponent(code)}/cancel`, {
    method: "POST",
    body: { reason },
  });
}