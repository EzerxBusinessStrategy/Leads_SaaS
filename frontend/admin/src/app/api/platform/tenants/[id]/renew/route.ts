import { NextRequest, NextResponse } from "next/server";
import { companyRouteId } from "../../../../../../features/platform/tenant-route";
import { proxyPlatformApi } from "../../../session";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  const { id } = await context.params;
  const companyId = companyRouteId(id);
  if (!companyId) {
    return NextResponse.json({ message: "Enter a valid company record." }, { status: 400 });
  }
  return proxyPlatformApi(`/api/v1/platform/tenants/${companyId}/renew`, "POST", {});
}
