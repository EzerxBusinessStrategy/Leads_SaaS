import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../server/tenant-api-proxy";

export function POST(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/customers/accounts");
}
