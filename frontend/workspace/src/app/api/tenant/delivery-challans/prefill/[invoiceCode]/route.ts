import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const taxInvoiceCode = /^INV-\d{1,12}$/;

export async function GET(request: NextRequest, context: { params: Promise<{ invoiceCode: string }> }) {
  const { invoiceCode } = await context.params;
  if (!taxInvoiceCode.test(invoiceCode)) return NextResponse.json({ message: "Tax invoice not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/delivery-challans/prefill/${invoiceCode}`);
}