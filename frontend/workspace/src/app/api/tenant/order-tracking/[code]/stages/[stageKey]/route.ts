import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../../server/tenant-api-proxy";

const orderCode = /^OT-\d{1,12}$/;
const stageKey = /^[a-z0-9][a-z0-9-]{0,63}$/;

export async function PATCH(request: NextRequest, context: { params: Promise<{ code: string; stageKey: string }> }) {
  const params = await context.params;
  if (!orderCode.test(params.code) || !stageKey.test(params.stageKey)) {
    return NextResponse.json({ message: "Order stage not found." }, { status: 404 });
  }
  return proxyTenantApi(request, `/api/v1/tenant/order-tracking/${params.code}/stages/${params.stageKey}`, {
    maxBodyLength: 40_000,
  });
}