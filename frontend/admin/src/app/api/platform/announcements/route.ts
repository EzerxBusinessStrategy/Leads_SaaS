import { proxyPlatformApi } from "../session";

export function GET() {
  return proxyPlatformApi("/api/v1/platform/announcements", "GET");
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return proxyPlatformApi("/api/v1/platform/announcements", "POST", body);
}
