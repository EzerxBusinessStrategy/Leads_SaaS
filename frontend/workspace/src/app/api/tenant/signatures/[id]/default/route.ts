import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const stampId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!stampId.test(id)) return NextResponse.json({ message: "Signature not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/signatures/${id}/default`);
}
