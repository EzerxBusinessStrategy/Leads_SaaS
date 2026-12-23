import { proxyPlatformApi } from "../../session";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyPlatformApi(`/api/v1/platform/payments/${encodeURIComponent(id)}`, "GET");
}
