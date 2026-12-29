import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/workspace-appearance");
}

export function PATCH(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/workspace-appearance");
}
