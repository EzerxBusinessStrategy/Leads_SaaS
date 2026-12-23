import { NextResponse } from "next/server";
import { companyRouteId } from "../../../../../../features/platform/tenant-route";
import { proxyPlatformApi } from "../../../session";

const pagePattern = /^[1-9]\d*$/;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const companyId = companyRouteId(id);
  if (!companyId) {
    return NextResponse.json({ message: "Enter a valid company record." }, { status: 400 });
  }
  const url = new URL(request.url);
  const page = url.searchParams.get("page") ?? "1";
  const pageSize = url.searchParams.get("pageSize") ?? "10";
  if (!pagePattern.test(page) || !pagePattern.test(pageSize) || Number(pageSize) > 50) {
    return NextResponse.json({ message: "Enter a valid audit page." }, { status: 400 });
  }
  return proxyPlatformApi(
    `/api/v1/platform/tenants/${companyId}/audit?page=${encodeURIComponent(page)}&pageSize=${encodeURIComponent(pageSize)}`,
    "GET",
  );
}
