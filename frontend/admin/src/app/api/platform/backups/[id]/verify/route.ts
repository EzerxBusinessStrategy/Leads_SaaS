import { proxyPlatformApi } from "../../../session";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyPlatformApi(`/api/v1/platform/backups/${encodeURIComponent(id)}/verify`, "POST", {}, 30000);
}
