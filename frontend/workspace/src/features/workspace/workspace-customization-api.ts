import { tenantApi } from "./tenant-api";
import type { TenantAppearance } from "./appearance-theme";

export type AppearanceAssetKind = "logo" | "favicon" | "background";

export type AppearanceResponse = {
  appearance: TenantAppearance;
  assets: Record<AppearanceAssetKind, boolean>;
  version: number;
  updatedAt: string | null;
  persisted: boolean;
};

export type LeadPipelineResponse = {
  stages: string[];
  version: number;
  updatedAt: string | null;
  persisted: boolean;
};

export type WorkspaceTemplate = {
  key: "quotation" | "sales_outreach" | "payment_receipt" | "follow_up_email";
  title: string;
  body: string;
  updatedAt: string | null;
};

export function fetchWorkspaceAppearance(signal?: AbortSignal) {
  return tenantApi<AppearanceResponse>("/api/tenant/workspace-appearance", signal ? { signal } : {});
}

export function saveWorkspaceAppearance(appearance: TenantAppearance) {
  return tenantApi<AppearanceResponse>("/api/tenant/workspace-appearance", {
    method: "PATCH",
    body: { appearance },
  });
}

export function fetchAppearanceAsset(kind: AppearanceAssetKind, signal?: AbortSignal) {
  return tenantApi<{ asset: { kind: string; contentType: string; dataUrl: string } }>(
    `/api/tenant/workspace-appearance/assets/${kind}`,
    signal ? { signal } : {},
  );
}

export function saveAppearanceAsset(kind: AppearanceAssetKind, dataBase64: string | null) {
  return tenantApi<AppearanceResponse>(`/api/tenant/workspace-appearance/assets/${kind}`, {
    method: "POST",
    body: { dataBase64 },
  });
}

export function fetchLeadPipeline(signal?: AbortSignal) {
  return tenantApi<LeadPipelineResponse>("/api/tenant/lead-pipeline", signal ? { signal } : {});
}

export function saveLeadPipeline(stages: string[]) {
  return tenantApi<LeadPipelineResponse>("/api/tenant/lead-pipeline", {
    method: "PATCH",
    body: { stages },
  });
}

export function fetchWorkspaceTemplates(signal?: AbortSignal) {
  return tenantApi<{ templates: WorkspaceTemplate[]; persisted: boolean }>(
    "/api/tenant/workspace-templates",
    signal ? { signal } : {},
  );
}

export function saveWorkspaceTemplate(key: WorkspaceTemplate["key"], title: string, body: string) {
  return tenantApi<{ templates: WorkspaceTemplate[]; persisted: boolean }>(
    `/api/tenant/workspace-templates/${key}`,
    { method: "PATCH", body: { title, body } },
  );
}

export async function fileToDataBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
