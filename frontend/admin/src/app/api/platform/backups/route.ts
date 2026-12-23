import { proxyPlatformApi } from "../session";

export function GET() {
  return proxyPlatformApi("/api/v1/platform/backups", "GET", undefined, 30000);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return proxyPlatformApi("/api/v1/platform/backups", "POST", body, 30000);
}
