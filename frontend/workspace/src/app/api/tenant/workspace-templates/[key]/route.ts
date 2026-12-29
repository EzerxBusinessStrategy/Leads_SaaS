import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../server/tenant-api-proxy";

export function PATCH(request: NextRequest, context: { params: Promise<{ key: string }> }) {
  return context.params.then(({ key }) =>
    proxyTenantApi(request, `/api/v1/tenant/workspace-templates/${encodeURIComponent(key)}`),
  );
}
