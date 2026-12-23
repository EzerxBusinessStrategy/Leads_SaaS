import { proxyPlatformApi } from "../../session";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyPlatformApi(`/api/v1/platform/tickets/${encodeURIComponent(id)}`, "GET");
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return proxyPlatformApi(`/api/v1/platform/tickets/${encodeURIComponent(id)}`, "PATCH", body);
}
