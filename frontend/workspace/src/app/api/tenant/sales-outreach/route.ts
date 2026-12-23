import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/sales-outreach");
}

export function POST(request: NextRequest) {
  // An outreach carries its message, commercial details and attached document links.
  return proxyTenantApi(request, "/api/v1/tenant/sales-outreach", { maxBodyLength: 80 * 1024 });
}