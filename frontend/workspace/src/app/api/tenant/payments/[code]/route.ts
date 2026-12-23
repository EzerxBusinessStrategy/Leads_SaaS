import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../server/tenant-api-proxy";

const paymentCode = /^PAY-\d{1,12}$/;

export async function PATCH(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!paymentCode.test(code)) return NextResponse.json({ message: "Payment not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/payments/${code}`);
}
