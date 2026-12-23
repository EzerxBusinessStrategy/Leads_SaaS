import { tenantApi } from "../workspace/tenant-api";

export type ProformaStatus = "Draft" | "Issued" | "Cancelled";

export type ApiProforma = {
  code: string;
  leadCode: string | null;
  leadName: string;
  quotationCode: string | null;
  customerName: string;
  customerEmail: string;
  subject: string;
  documentType: "Domestic" | "Export";
  proformaDate: string;
  currency: string;
  subtotal: string | null;
  taxAmount: string | null;
  total: string | null;
  status: ProformaStatus;
  details: Array<{ section: string; fields: Array<{ label: string; value: string }> }>;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type ProformaPage = { total: number; limit: number; offset: number; items: ApiProforma[] };

export function fetchProformas(query: string, signal?: AbortSignal) {
  return tenantApi<ProformaPage>(`/api/tenant/proforma-invoices${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function createProforma(values: {
  leadCode: string;
  quotationCode: string;
  customerName: string;
  customerEmail?: string;
  subject?: string;
  documentType: "Domestic" | "Export";
  proformaDate: string;
  currency?: string;
  subtotal?: string;
  taxAmount?: string;
  details: ApiProforma["details"];
}) {
  return tenantApi<ApiProforma>("/api/tenant/proforma-invoices", { method: "POST", body: values });
}

export function setProformaStatus(code: string, status: "Issued" | "Cancelled") {
  return tenantApi<ApiProforma>(`/api/tenant/proforma-invoices/${encodeURIComponent(code)}/status`, {
    method: "POST",
    body: { status },
  });
}