import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const proformaCode = /^PI-\d{1,12}$/;

export async function POST(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!proformaCode.test(code)) {
    return NextResponse.json({ message: "Proforma invoice not found." }, { status: 404 });
  }
  return proxyTenantApi(request, `/api/v1/tenant/proforma-invoices/${code}/status`);
}