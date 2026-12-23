import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../server/tenant-api-proxy";

const outreachCode = /^OUT-\d{1,12}$/;

export async function PATCH(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!outreachCode.test(code)) return NextResponse.json({ message: "Outreach not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/sales-outreach/${code}`, { maxBodyLength: 80 * 1024 });
}