import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const quotationCode = /^QT-\d{1,12}$/;

export async function GET(request: NextRequest, context: { params: Promise<{ quotationCode: string }> }) {
  const { quotationCode: code } = await context.params;
  if (!quotationCode.test(code)) return NextResponse.json({ message: "Quotation not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/order-tracking/prefill/${code}`);
}
