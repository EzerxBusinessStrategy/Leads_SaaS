import { proxyPlatformApi } from "../../../session";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return proxyPlatformApi(`/api/v1/platform/backups/${encodeURIComponent(id)}/restore`, "POST", body, 30000);
}
