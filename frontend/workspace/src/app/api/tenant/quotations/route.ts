import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../server/tenant-api-proxy";

export function GET(request: NextRequest) {
  return proxyTenantApi(request, "/api/v1/tenant/quotations");
}

export function POST(request: NextRequest) {
  // A quotation carries its item and term details, so it needs more room than other writes.
  return proxyTenantApi(request, "/api/v1/tenant/quotations", { maxBodyLength: 80 * 1024 });
}
