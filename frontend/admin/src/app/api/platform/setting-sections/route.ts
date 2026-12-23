import { proxyPlatformApi } from "../session";

export function GET() {
  return proxyPlatformApi("/api/v1/platform/setting-sections", "GET");
}
