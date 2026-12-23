import { tenantApi } from "../workspace/tenant-api";

export const workspaceSearchDebounceMs = 500;

export type WorkspaceSearchKind =
  | "page"
  | "setting"
  | "lead"
  | "quotation"
  | "proforma"
  | "outreach"
  | "tax-invoice"
  | "payment"
  | "e-invoice"
  | "e-waybill"
  | "challan"
  | "order";

export type WorkspaceSearchHit = {
  kind: WorkspaceSearchKind;
  title: string;
  subtitle: string;
  code: string;
  href: string;
};

export type WorkspaceSearchResponse = {
  query: string;
  results: WorkspaceSearchHit[];
};

export const workspaceSearchKindLabels: Record<WorkspaceSearchKind, string> = {
  page: "Pages",
  setting: "Settings",
  lead: "Leads",
  quotation: "Quotations",
  proforma: "Proforma invoices",
  outreach: "Sales outreach",
  "tax-invoice": "Tax invoices",
  payment: "Payments",
  "e-invoice": "E-Invoices",
  "e-waybill": "E-Waybills",
  challan: "Delivery challans",
  order: "Orders",
};

export function fetchWorkspaceSearch(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({ q: query });
  return tenantApi<WorkspaceSearchResponse>(`/api/tenant/search?${params.toString()}`, { signal });
}

export function groupWorkspaceSearchHits(results: WorkspaceSearchHit[]) {
  const groups: Array<{ kind: WorkspaceSearchKind; label: string; items: WorkspaceSearchHit[] }> = [];
  for (const hit of results) {
    const current = groups.find((group) => group.kind === hit.kind);
    if (current) current.items.push(hit);
    else groups.push({ kind: hit.kind, label: workspaceSearchKindLabels[hit.kind], items: [hit] });
  }
  return groups;
}
