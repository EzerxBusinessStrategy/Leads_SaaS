import { describe, expect, it } from "vitest";
import { backupDirectoryRow, formatBackupInstantParts, parsePlatformBackupReport } from "./backup-directory";

describe("backup directory mapping", () => {
  it("maps live recovery scopes and backup jobs onto table rows", () => {
    const report = parsePlatformBackupReport({
      summary: {
        recoveryReady: "Degraded",
        lastSuccessfulBackup: null,
        nextScheduled: "2026-12-17T02:00:00+05:30",
        retentionDays: 30,
        rpoHours: 24,
        rtoHours: 4,
        failedJobs: 0,
        persisted: false,
        issue: "Backup job history is stored in API memory until migration 0018 is applied.",
      },
      policy: { schedule: "Daily 02:00 IST", retentionDays: 30, rpoHours: 24, rtoHours: 4 },
      records: [
        {
          id: "scope-postgresql",
          kind: "scope",
          backup: "PostgreSQL company catalog",
          scope: "Managed PostgreSQL",
          status: "Healthy",
          severity: "healthy",
          retentionDays: 30,
          recovery: "Ready",
          checksum: "",
          sizeBytes: 0,
          source: "Live platform read",
          issue: "None",
          actor: "Live check",
          createdAt: "2026-12-16T11:40:00.000Z",
          hasArtifact: false,
          count: 4,
        },
        {
          id: "BKP-000001",
          kind: "backup",
          backup: "On-demand platform backup",
          scope: "Platform catalog",
          status: "Succeeded",
          severity: "healthy",
          retentionDays: 30,
          recovery: "Not verified",
          checksum: "abcdef1234567890",
          sizeBytes: 2048,
          source: "Live platform snapshot",
          issue: "None",
          actor: "demo@ezerx.in",
          createdAt: "2026-12-16T11:41:00.000Z",
          hasArtifact: true,
        },
      ],
    });
    expect(report.summary.recoveryReady).toBe("Degraded");
    expect(report.records).toHaveLength(2);
    const scope = backupDirectoryRow(report.records[0]!);
    const job = backupDirectoryRow(report.records[1]!);
    expect(scope.kind).toBe("Recovery scope");
    expect(scope.severity).toBe("Healthy");
    expect(scope.count).toBe("4");
    expect(job.kind).toBe("Backup job");
    expect(job.checksum).toBe("abcdef123456");
    expect(job.size).toBe("2.0 KB");
    expect(job.hasArtifact).toBe("yes");
  });

  it("drops incomplete backup rows", () => {
    expect(parsePlatformBackupReport({ records: [{ id: "broken" }, null] }).records).toEqual([]);
    expect(parsePlatformBackupReport(null).records).toEqual([]);
  });
});
