import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../server/tenant-api-proxy";

const orderCode = /^OT-\d{1,12}$/;

export async function GET(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!orderCode.test(code)) return NextResponse.json({ message: "Order not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/order-tracking/${code}`);
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!orderCode.test(code)) return NextResponse.json({ message: "Order not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/order-tracking/${code}`);
}