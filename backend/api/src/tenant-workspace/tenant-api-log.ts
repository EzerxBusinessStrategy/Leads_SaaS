const tenantApiPrefix = "/api/v1/tenant";
const skippedLogReads = new Set(["/api/v1/tenant/admin/logs", "/api/v1/tenant/admin/api-logs"]);
const recordedMethods = new Set(["GET", "POST", "PATCH", "PUT", "DELETE"]);

export function tenantApiRequestPath(url: string | undefined): string | null {
  if (!url) return null;
  const path = url.split("?")[0] ?? "";
  if (!path.startsWith(tenantApiPrefix) || path.length > 240) return null;
  return path;
}

export function shouldRecordTenantApiLog(method: string | undefined, path: string | null): boolean {
  if (!path || !method) return false;
  if (!recordedMethods.has(method.toUpperCase())) return false;
  if (method.toUpperCase() === "GET" && skippedLogReads.has(path)) return false;
  return true;
}

export function httpStatusFromUnknown(error: unknown): number {
  if (error && typeof error === "object" && "getStatus" in error && typeof error.getStatus === "function") {
    const status = error.getStatus();
    if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) return status;
  }
  return 500;
}

export function isMissingApiLogStore(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? "";
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    message.includes("tenant_api_request_log_list") ||
    message.includes("tenant_api_request_log_write")
  );
}
