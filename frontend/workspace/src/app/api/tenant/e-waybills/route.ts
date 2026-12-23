import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/e-waybills");
}

export function POST(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/e-waybills");
}