import { NextResponse } from "next/server";
import { companyRouteId } from "../../../../../../features/platform/tenant-route";
import { proxyPlatformApi } from "../../../session";

export async function GET(_request: unknown, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const companyId = companyRouteId(id);
  if (!companyId) {
    return NextResponse.json({ message: "Enter a valid company record." }, { status: 400 });
  }
  return proxyPlatformApi(`/api/v1/platform/tenants/${companyId}/billing`, "GET");
}
