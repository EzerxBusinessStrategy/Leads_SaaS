import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/tax-invoices");
}

export function POST(request: NextRequest) {
  // An invoice carries its item and section details, so it needs more room than other writes.
  return proxyTenantApi(request, "/api/v1/tenant/tax-invoices", { maxBodyLength: 80 * 1024 });
}
