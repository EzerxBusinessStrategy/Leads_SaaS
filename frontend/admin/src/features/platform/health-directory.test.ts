import { describe, expect, it } from "vitest";
import { filterRows, filterSchemas } from "./filtering";
import { formatLatency, healthDirectoryRow, parsePlatformHealthList } from "./health-directory";

const payload = {
  services: [
    {
      id: "postgresql",
      name: "PostgreSQL",
      endpoint: "RPC platform_list_tenants",
      state: "connected",
      severity: "healthy",
      status: "Healthy",
      latencyMs: 18,
      checkedAt: "2026-12-16T11:20:00.000Z",
      issue: "None",
      detail: "2 tenant records are available.",
    },
    {
      id: "usage-collection",
      name: "Usage collection jobs",
      endpoint: "platform.usage_jobs",
      state: "not_connected",
      severity: "warning",
      status: "Degraded",
      latencyMs: 9,
      checkedAt: "2026-12-16T11:20:00.000Z",
      issue: "Usage collection jobs are unavailable because migration 0017 is not applied.",
      detail: "Usage collection jobs are unavailable.",
    },
    {
      id: "api-process",
      name: "Node.js API",
      endpoint: "GET /health",
      state: "down",
      severity: "severe",
      status: "Down",
      latencyMs: 6001,
      checkedAt: "2026-12-16T11:20:00.000Z",
      issue: "The API process did not return a healthy /health response. The request timed out after 6 seconds.",
      detail: "The API process is unavailable.",
    },
  ],
};

describe("health directory", () => {
  it("maps live health checks into searchable table rows", () => {
    const rows = parsePlatformHealthList(payload).map(healthDirectoryRow);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      service: "PostgreSQL",
      status: "Healthy",
      severity: "Healthy",
      latency: "18 ms",
      issue: "None",
    });
    expect(rows[1]?.issue).toContain("0017");
    expect(rows[2]?.status).toBe("Down");
    expect(formatLatency(null)).toBe("—");
    const schema = filterSchemas.health!;
    expect(filterRows(rows, schema, "0017", {}, []).map((row) => row.service)).toEqual(["Usage collection jobs"]);
    expect(filterRows(rows, schema, "", { status: "Down" }, []).map((row) => row.service)).toEqual(["Node.js API"]);
  });

  it("drops malformed health rows instead of inventing telemetry", () => {
    expect(parsePlatformHealthList({ services: [{ name: "Broken" }, payload.services[0]] })).toHaveLength(1);
    expect(parsePlatformHealthList(null)).toEqual([]);
  });
});
