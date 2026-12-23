import { NextRequest } from "next/server";
import { proxyPlatformApi } from "../session";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.toString();
  return proxyPlatformApi(`/api/v1/platform/dashboard${query ? `?${query}` : ""}`, "GET");
}
