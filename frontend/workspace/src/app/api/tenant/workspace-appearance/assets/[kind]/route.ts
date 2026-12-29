import type { NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

export function GET(request: NextRequest, context: { params: Promise<{ kind: string }> }) {
  return context.params.then(({ kind }) =>
    proxyTenantApi(request, `/api/v1/tenant/workspace-appearance/assets/${encodeURIComponent(kind)}`),
  );
}

export function POST(request: NextRequest, context: { params: Promise<{ kind: string }> }) {
  return context.params.then(({ kind }) =>
    proxyTenantApi(request, `/api/v1/tenant/workspace-appearance/assets/${encodeURIComponent(kind)}`, {
      maxBodyLength: 3_200_000,
    }),
  );
}
