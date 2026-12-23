import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const eInvoiceCode = /^EI-\d{1,12}$/;

export async function POST(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!eInvoiceCode.test(code)) return NextResponse.json({ message: "E-invoice not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/e-invoices/${code}/cancel`);
}
