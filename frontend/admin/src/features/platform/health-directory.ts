import type { PlatformRow } from "./data";
import { formatIstDateTime } from "./usage-directory";

export type PlatformHealthSeverity = "healthy" | "warning" | "severe";

export type PlatformHealthService = {
  id: string;
  name: string;
  endpoint: string;
  state: "connected" | "not_connected" | "down";
  severity: PlatformHealthSeverity;
  status: "Healthy" | "Degraded" | "Down";
  latencyMs: number | null;
  checkedAt: string | null;
  issue: string;
  detail: string;
};

export function parsePlatformHealthList(value: unknown): PlatformHealthService[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const services = (value as { services?: unknown }).services;
  if (!Array.isArray(services)) return [];
  return services.flatMap((entry, index) => {
    const service = readHealthService(entry, index);
    return service ? [service] : [];
  });
}

export function healthDirectoryRow(service: PlatformHealthService): PlatformRow {
  return {
    id: service.id,
    service: service.name,
    endpoint: service.endpoint,
    status: service.status,
    severity: severityLabel(service.severity),
    latency: formatLatency(service.latencyMs),
    lastCheck: service.checkedAt ? formatIstDateTime(service.checkedAt) : "—",
    issue: service.issue,
    detail: service.detail,
  };
}

export function formatLatency(value: number | null) {
  if (value === null || !Number.isFinite(value) || value < 0) return "—";
  return `${Math.round(value)} ms`;
}

function severityLabel(severity: PlatformHealthSeverity) {
  switch (severity) {
    case "healthy":
      return "Healthy";
    case "warning":
      return "Warning";
    case "severe":
      return "Severe";
    default: {
      const exhaustive: never = severity;
      return exhaustive;
    }
  }
}

function readHealthService(value: unknown, index: number): PlatformHealthService | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string" || !row.name.trim()) return null;
  const state = row.state === "connected" || row.state === "not_connected" || row.state === "down" ? row.state : null;
  if (!state) return null;
  const severity = readSeverity(row.severity, state);
  const status =
    row.status === "Healthy" || row.status === "Degraded" || row.status === "Down"
      ? row.status
      : severity === "healthy"
        ? "Healthy"
        : severity === "warning"
          ? "Degraded"
          : "Down";
  const latencyMs =
    row.latencyMs === null || row.latencyMs === undefined
      ? null
      : typeof row.latencyMs === "number" && Number.isFinite(row.latencyMs)
        ? row.latencyMs
        : null;
  return {
    id: typeof row.id === "string" && row.id.trim() ? row.id : `svc_${index + 1}`,
    name: row.name,
    endpoint: typeof row.endpoint === "string" && row.endpoint.trim() ? row.endpoint : "—",
    state,
    severity,
    status,
    latencyMs,
    checkedAt: typeof row.checkedAt === "string" ? row.checkedAt : null,
    issue:
      typeof row.issue === "string" && row.issue.trim()
        ? row.issue
        : severity === "healthy"
          ? "None"
          : typeof row.detail === "string" && row.detail.trim()
            ? row.detail
            : "This check is not healthy.",
    detail: typeof row.detail === "string" ? row.detail : "",
  };
}

function readSeverity(value: unknown, state: PlatformHealthService["state"]): PlatformHealthSeverity {
  if (value === "healthy" || value === "warning" || value === "severe") return value;
  if (state === "down") return "severe";
  if (state === "not_connected") return "warning";
  return "healthy";
}
