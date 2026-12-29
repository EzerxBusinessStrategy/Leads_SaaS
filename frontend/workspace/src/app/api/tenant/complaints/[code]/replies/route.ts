import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

export async function POST(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  return proxyTenantApi(request, `/api/v1/tenant/complaints/${encodeURIComponent(code)}/replies`);
}
