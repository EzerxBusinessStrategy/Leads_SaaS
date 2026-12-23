import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/proforma-invoices");
}

export function POST(request: NextRequest) {
  // A proforma invoice carries its item and term details, so it needs more room than other writes.
  return proxyTenantApi(request, "/api/v1/tenant/proforma-invoices", { maxBodyLength: 80 * 1024 });
}