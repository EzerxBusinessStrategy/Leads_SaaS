import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/sales-outreach-settings");
}

export function PATCH(request: NextRequest) {
  // The letterhead header or footer image is sent as a bounded data URL, one image per request.
  return proxyTenantApi(request, "/api/v1/tenant/sales-outreach-settings", { maxBodyLength: 330 * 1024 });
}