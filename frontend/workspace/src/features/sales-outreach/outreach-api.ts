import { tenantApi } from "../workspace/tenant-api";
import type { SalesOutreachDocument } from "../workspace/mock-data";

export const outreachStatuses = ["Draft", "Email draft opened", "Sent"] as const;
export type OutreachStatus = (typeof outreachStatuses)[number];

export type ApiOutreach = {
  code: string;
  leadCode: string | null;
  leadName: string;
  date: string;
  subject: string;
  salutation: string;
  recipientName: string;
  organization: string;
  email: string;
  mobile: string;
  contactPerson: string;
  message: string;
  signature: string;
  sectionHeading: string;
  priceLabel: string;
  priceSuffix: string;
  currency: string;
  amount: string | null;
  includesHeading: string;
  includesItems: string;
  internalNotes: string;
  documents: SalesOutreachDocument[];
  status: OutreachStatus;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
};

export type OutreachPage = { total: number; limit: number; offset: number; items: ApiOutreach[] };

export type OutreachSaveRequest = Omit<
  ApiOutreach,
  "code" | "leadName" | "status" | "ownerRef" | "ownerName" | "createdAt" | "updatedAt" | "leadCode"
> & { leadCode: string; status?: "Draft" | "Email draft opened" };

export type ApiOutreachSettings = {
  headerImage: string;
  footerImage: string;
  /** Only the keys the company saved. */
  defaults: Partial<{
    signature: string;
    sectionHeading: string;
    priceLabel: string;
    priceSuffix: string;
    currency: string;
    amount: string;
    includesHeading: string;
    includesItems: string;
  }>;
  documents: SalesOutreachDocument[];
  updatedAt: string | null;
};

export type OutreachSettingsPatch = Partial<Pick<ApiOutreachSettings, "headerImage" | "footerImage" | "documents">> & {
  defaults?: Required<ApiOutreachSettings["defaults"]>;
};

export function fetchOutreach(query: string, signal?: AbortSignal) {
  return tenantApi<OutreachPage>(`/api/tenant/sales-outreach${query ? `?${query}` : ""}`, signal ? { signal } : {});
}

export function createOutreach(values: OutreachSaveRequest) {
  return tenantApi<ApiOutreach>("/api/tenant/sales-outreach", { method: "POST", body: values });
}

export function updateOutreach(code: string, values: OutreachSaveRequest) {
  return tenantApi<ApiOutreach>(`/api/tenant/sales-outreach/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: values,
  });
}

export function setOutreachStatus(code: string, status: "Sent") {
  return tenantApi<ApiOutreach>(`/api/tenant/sales-outreach/${encodeURIComponent(code)}/status`, {
    method: "POST",
    body: { status },
  });
}

export function fetchOutreachSettings(signal?: AbortSignal) {
  return tenantApi<ApiOutreachSettings>("/api/tenant/sales-outreach-settings", signal ? { signal } : {});
}

export function saveOutreachSettings(patch: OutreachSettingsPatch) {
  return tenantApi<ApiOutreachSettings>("/api/tenant/sales-outreach-settings", { method: "PATCH", body: patch });
}