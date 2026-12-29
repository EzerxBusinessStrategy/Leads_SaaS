import { tenantApi } from "../workspace/tenant-api";
import { compactPngPreview } from "./signature-stamp";

export type ApiWorkspaceUser = {
  id: string;
  name: string;
  email: string;
  role: "company_admin" | "employee";
  featurePaths: string[];
};

export type ApiActivityEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  module: string;
};

export type ApiSignatureStamp = {
  id: string;
  label: string;
  fileName: string;
  isDefault: boolean;
  preview: string;
};

export async function loadWorkspaceUsers() {
  const body = await tenantApi<{ users: ApiWorkspaceUser[] }>("/api/tenant/admin/users");
  return body.users;
}

export async function createWorkspaceUser(input: {
  name: string;
  email: string;
  password: string;
  featurePaths: string[];
}) {
  const body = await tenantApi<{ user: ApiWorkspaceUser }>("/api/tenant/admin/users", {
    method: "POST",
    body: input,
  });
  return body.user;
}

export async function updateWorkspaceUserAccess(id: string, featurePaths: string[]) {
  const body = await tenantApi<{ user: ApiWorkspaceUser }>(`/api/tenant/admin/users/${id}`, {
    method: "PATCH",
    body: { featurePaths },
  });
  return body.user;
}

export const activityModules = [
  "Admin",
  "Leads",
  "Customers",
  "Sales documents",
  "Finance",
  "Operations",
  "Support",
  "Workspace",
] as const;

export type ActivityModule = (typeof activityModules)[number];

export type ActivityLogQuery = {
  q?: string;
  actor?: string;
  module?: string;
  action?: string;
  from?: string;
  to?: string;
  timezone?: string;
  limit?: number;
  offset?: number;
};

export type ActivityLogPage = {
  events: ApiActivityEvent[];
  total: number;
  limit: number;
  offset: number;
  actors: string[];
  actions: string[];
};

export type ApiRequestLogEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
};

export type ApiLogQuery = {
  q?: string;
  actor?: string;
  method?: string;
  status?: string;
  from?: string;
  to?: string;
  timezone?: string;
  limit?: number;
  offset?: number;
};

export type ApiLogPage = {
  events: ApiRequestLogEvent[];
  total: number;
  limit: number;
  offset: number;
  actors: string[];
  methods: string[];
};

export async function loadWorkspaceLogs(query: ActivityLogQuery = {}) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.actor) params.set("actor", query.actor);
  if (query.module) params.set("module", query.module);
  if (query.action) params.set("action", query.action);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.timezone) params.set("timezone", query.timezone);
  params.set("limit", String(query.limit ?? 25));
  params.set("offset", String(query.offset ?? 0));
  return tenantApi<ActivityLogPage>(`/api/tenant/admin/logs?${params.toString()}`);
}

export async function loadWorkspaceApiLogs(query: ApiLogQuery = {}) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.actor) params.set("actor", query.actor);
  if (query.method) params.set("method", query.method);
  if (query.status) params.set("status", query.status);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.timezone) params.set("timezone", query.timezone);
  params.set("limit", String(query.limit ?? 25));
  params.set("offset", String(query.offset ?? 0));
  return tenantApi<ApiLogPage>(`/api/tenant/admin/api-logs?${params.toString()}`);
}

export async function loadSignatureStamps() {
  const body = await tenantApi<{ stamps: ApiSignatureStamp[] }>("/api/tenant/signatures");
  return body.stamps.map((stamp) => ({ ...stamp, preview: compactPngPreview(stamp.preview) }));
}

export async function uploadSignatureStamp(input: {
  label: string;
  fileName: string;
  pngBase64: string;
  isDefault: boolean;
}) {
  const body = await tenantApi<{ stamp: ApiSignatureStamp }>("/api/tenant/signatures", {
    method: "POST",
    body: input,
  });
  return body.stamp;
}

export async function setDefaultSignatureStamp(id: string) {
  const body = await tenantApi<{ stamp: ApiSignatureStamp }>(`/api/tenant/signatures/${id}/default`, {
    method: "PATCH",
    body: {},
  });
  return body.stamp;
}

export async function deleteSignatureStamp(id: string) {
  await tenantApi<{ deleted: boolean }>(`/api/tenant/signatures/${id}`, { method: "DELETE" });
}
