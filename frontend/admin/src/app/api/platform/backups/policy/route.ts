import { proxyPlatformApi } from "../../session";

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return proxyPlatformApi("/api/v1/platform/backups/policy", "PATCH", body, 30000);
}
