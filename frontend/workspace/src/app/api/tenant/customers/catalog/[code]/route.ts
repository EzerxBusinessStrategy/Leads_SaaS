import { NextResponse, type NextRequest } from "next/server";
import { proxyTenantApi } from "../../../../../../server/tenant-api-proxy";

const catalogCode = /^CAT-\d{1,12}$/;

export async function PATCH(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!catalogCode.test(code)) return NextResponse.json({ message: "Catalog item not found." }, { status: 404 });
  return proxyTenantApi(request, `/api/v1/tenant/customers/catalog/${code}`);
}
