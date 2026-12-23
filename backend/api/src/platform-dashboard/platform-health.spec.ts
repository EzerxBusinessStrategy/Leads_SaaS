import { describe, expect, it } from "vitest";
import { platformTone } from "./dashboard-report.js";
import {
  healthLabel,
  healthState,
  isMissingDatabaseObject,
  makeHealthCheck,
  severityFromState,
  sortHealthChecks,
} from "./platform-health.js";

describe("platform health mapping", () => {
  it("maps healthy, warning, and severe checks onto operator labels", () => {
    expect(healthLabel("healthy")).toBe("Healthy");
    expect(healthLabel("warning")).toBe("Degraded");
    expect(healthLabel("severe")).toBe("Down");
    expect(healthState("healthy")).toBe("connected");
    expect(healthState("warning")).toBe("not_connected");
    expect(healthState("severe")).toBe("down");
    expect(severityFromState("connected")).toBe("healthy");
    expect(severityFromState("not_connected")).toBe("warning");
    expect(severityFromState("down")).toBe("severe");
  });

  it("keeps issue text only when a check is not healthy", () => {
    const healthy = makeHealthCheck({
      id: "postgresql",
      name: "PostgreSQL",
      endpoint: "RPC platform_list_tenants",
      severity: "healthy",
      latencyMs: 12,
      checkedAt: "2026-12-16T11:20:00.000Z",
      issue: "should be hidden",
      detail: "2 tenant records are available.",
    });
    const severe = makeHealthCheck({
      id: "postgresql",
      name: "PostgreSQL",
      endpoint: "RPC platform_list_tenants",
      severity: "severe",
      latencyMs: 40,
      checkedAt: "2026-12-16T11:20:00.000Z",
      issue: "The database query for company records failed.",
      detail: "The database query failed.",
    });
    expect(healthy.issue).toBe("None");
    expect(severe.issue).toBe("The database query for company records failed.");
    expect(severe.status).toBe("Down");
  });

  it("sorts severe and warning checks ahead of healthy rows", () => {
    const rows = sortHealthChecks([
      makeHealthCheck({
        id: "plans",
        name: "Plans API",
        endpoint: "GET /api/v1/platform/plans",
        severity: "healthy",
        latencyMs: 8,
        checkedAt: "2026-12-16T11:20:00.000Z",
        issue: "None",
        detail: "ok",
      }),
      makeHealthCheck({
        id: "usage-jobs",
        name: "Usage collection jobs",
        endpoint: "platform.usage_jobs",
        severity: "warning",
        latencyMs: 5,
        checkedAt: "2026-12-16T11:20:00.000Z",
        issue: "Migration 0017 is not applied.",
        detail: "unavailable",
      }),
      makeHealthCheck({
        id: "postgresql",
        name: "PostgreSQL",
        endpoint: "RPC platform_list_tenants",
        severity: "severe",
        latencyMs: 20,
        checkedAt: "2026-12-16T11:20:00.000Z",
        issue: "The database query failed.",
        detail: "down",
      }),
    ]);
    expect(rows.map((row) => row.id)).toEqual(["postgresql", "usage-jobs", "plans"]);
  });

  it("treats missing tables and functions as readable deployment gaps", () => {
    expect(isMissingDatabaseObject({ code: "PGRST202", message: "Could not find the function" })).toBe(true);
    expect(isMissingDatabaseObject({ code: "42P01", message: "relation does not exist" })).toBe(true);
    expect(isMissingDatabaseObject({ code: "42501", message: "permission denied" })).toBe(false);
  });

  it("turns overall status red when any check is severe", () => {
    expect(
      platformTone([
        makeHealthCheck({
          id: "postgresql",
          name: "PostgreSQL",
          endpoint: "RPC platform_list_tenants",
          severity: "severe",
          latencyMs: 20,
          checkedAt: "2026-12-16T11:20:00.000Z",
          issue: "The database query failed.",
          detail: "down",
        }),
        makeHealthCheck({
          id: "plans",
          name: "Plans API",
          endpoint: "GET /api/v1/platform/plans",
          severity: "healthy",
          latencyMs: 8,
          checkedAt: "2026-12-16T11:20:00.000Z",
          issue: "None",
          detail: "ok",
        }),
      ]),
    ).toBe("red");
  });
});
