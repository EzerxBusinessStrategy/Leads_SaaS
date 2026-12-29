import type { NextRequest } from "next/server";
import { proxyPublicApi } from "../../../../../server/public-api-proxy";

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return proxyPublicApi(request, `/api/v1/public/complaints/${encodeURIComponent(slug)}`);
}

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return proxyPublicApi(request, `/api/v1/public/complaints/${encodeURIComponent(slug)}`);
}
