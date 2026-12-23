import { proxyPlatformDownload } from "../../../session";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyPlatformDownload(`/api/v1/platform/backups/${encodeURIComponent(id)}/download`, 30000);
}
