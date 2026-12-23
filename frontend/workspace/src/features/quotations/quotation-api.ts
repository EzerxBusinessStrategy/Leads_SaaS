import { tenantApi } from "../workspace/tenant-api";

export type QuotationStatus = "Draft" | "Sent" | "Accepted" | "Rejected";
export type QuotationFilterStatus = QuotationStatus | "Expired";

export type ApiQuotation = {
  code: string;
  leadCode: string | null;
  leadName: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  documentType: "Domestic" | "Export";
  quotationDate: string;
  expiryDate: string;
  currency: string;
  subtotal: string | null;
  taxAmount: string | null;
  total: string | null;
  status: QuotationStatus;
  expired: boolean;
  details: Array<{ section: string; fields: Array<{ label: string; value: string }> }>;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type QuotationPage = { total: number; limit: number; offset: number; items: ApiQuotation[] };

export function fetchQuotations(query: string, signal?: AbortSignal) {
  return tenantApi<QuotationPage>(`/api/tenant/quotations${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function createQuotation(values: {
  leadCode: string;
  customerName: string;
  customerEmail?: string;
  subject?: string;
  documentType: "Domestic" | "Export";
  quotationDate: string;
  expiryDate: string;
  currency?: string;
  subtotal?: string;
  taxAmount?: string;
  details: ApiQuotation["details"];
}) {
  return tenantApi<ApiQuotation>("/api/tenant/quotations", { method: "POST", body: values });
}

export function updateQuotation(code: string, values: Parameters<typeof createQuotation>[0]) {
  return tenantApi<ApiQuotation>(`/api/tenant/quotations/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: values,
  });
}

export function deleteQuotation(code: string) {
  return tenantApi<{ code: string; deleted: true }>(`/api/tenant/quotations/${encodeURIComponent(code)}`, {
    method: "DELETE",
  });
}

export function setQuotationStatus(code: string, status: "Sent" | "Accepted" | "Rejected") {
  return tenantApi<ApiQuotation>(`/api/tenant/quotations/${encodeURIComponent(code)}/status`, {
    method: "POST",
    body: { status },
  });
}

export type ProformaDecisionResult = {
  quotationCode: string;
  leadCode: string | null;
  decision: "Yes" | "No";
};

export function recordProformaDecision(code: string, decision: "yes" | "no") {
  return tenantApi<ProformaDecisionResult>(
    `/api/tenant/quotations/${encodeURIComponent(code)}/proforma-decision`,
    { method: "POST", body: { decision } },
  );
}
