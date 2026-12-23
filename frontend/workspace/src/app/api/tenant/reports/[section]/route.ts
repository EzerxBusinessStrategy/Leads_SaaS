import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../server/tenant-api-proxy";

export async function GET(request: NextRequest, context: { params: Promise<{ section: string }> }) {
  const { section } = await context.params;
  return proxyTenantApi(request, `/api/v1/tenant/reports/${encodeURIComponent(section)}`);
}
