import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const leadCode = /^LD-\d{1,12}$/;

export async function GET(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!leadCode.test(code)) return NextResponse.json({ message: "Lead not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/leads/${code}/journey`);
}