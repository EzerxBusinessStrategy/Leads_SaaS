import { describe, expect, it } from "vitest";
import {
  buildBackupReport,
  checksumSnapshot,
  compareSnapshots,
  nextBackupRun,
  nextMemoryJobCode,
  parseBackupJobs,
  persistenceScope,
  readBackupPolicyUpdate,
  type BackupJobRecord,
  type BackupScopeRecord,
  type BackupSnapshot,
} from "./platform-backup.js";

const snapshot: BackupSnapshot = {
  collectedAt: "2026-12-16T11:40:00.000Z",
  tenants: [],
  plans: [],
  invoices: [],
  payments: [],
  usage: [],
  buckets: [],
  authUsers: 2,
  counts: { tenants: 2, plans: 3, invoices: 2, payments: 2, usage: 2, buckets: 1, authUsers: 2 },
};

const scope = (overrides: Partial<BackupScopeRecord> = {}): BackupScopeRecord => ({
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
  count: 2,
  ...overrides,
});

const job = (overrides: Partial<BackupJobRecord> = {}): BackupJobRecord => ({
  id: "BKP-000001",
  kind: "backup",
  backup: "On-demand platform backup",
  scope: "Platform catalog",
  status: "Succeeded",
  severity: "healthy",
  retentionDays: 30,
  recovery: "Not verified",
  checksum: "abc",
  sizeBytes: 120,
  source: "Live platform snapshot",
  issue: "None",
  actor: "Super Admin",
  scheduledSlot: "",
  createdAt: "2026-12-16T11:40:00.000Z",
  finishedAt: "2026-12-16T11:40:01.000Z",
  hasArtifact: true,
  ...overrides,
});

describe("platform backup mapping", () => {
  it("builds a live recovery report from scopes and stored jobs", () => {
    const report = buildBackupReport({
      scopes: [scope()],
      jobs: [job()],
      policy: { schedule: "Daily 02:00 IST", retentionDays: 30, rpoHours: 24, rtoHours: 4, updatedAt: null },
      persisted: true,
      now: new Date("2026-12-16T12:10:00.000Z"),
    });
    expect(report.summary.recoveryReady).toBe("Ready");
    expect(report.summary.lastSuccessfulBackup).toBe("2026-12-16T11:40:00.000Z");
    expect(report.summary.failedJobs).toBe(0);
    expect(report.records).toHaveLength(2);
  });

  it("marks recovery unavailable when a live scope is down", () => {
    const report = buildBackupReport({
      scopes: [scope({ severity: "severe", status: "Down", recovery: "Unavailable", issue: "Company catalog failed." })],
      jobs: [],
      policy: { schedule: "Daily 02:00 IST", retentionDays: 30, rpoHours: 24, rtoHours: 4, updatedAt: null },
      persisted: false,
    });
    expect(report.summary.recoveryReady).toBe("Unavailable");
    expect(report.summary.persisted).toBe(false);
    expect(report.summary.issue).toContain("recovery scopes are down");
  });

  it("records the persistence warning as its own live scope", () => {
    const row = persistenceScope({
      persisted: false,
      collectedAt: "2026-12-16T11:40:00.000Z",
      issue: "Backup job history is unavailable because migration 0018 is not applied.",
    });
    expect(row.status).toBe("Degraded");
    expect(row.issue).toContain("0018");
  });

  it("checksums a snapshot and detects live count drift", () => {
    expect(checksumSnapshot(snapshot)).toHaveLength(64);
    expect(
      compareSnapshots(
        { ...snapshot, counts: { ...snapshot.counts, tenants: 3 } },
        snapshot,
      ),
    ).toEqual(["Company records changed from 2 to 3."]);
  });

  it("rejects an invalid retention policy and accepts a valid schedule", () => {
    expect(readBackupPolicyUpdate({ retentionDays: 2 })).toBe("Retention must be between 7 and 365 days.");
    expect(readBackupPolicyUpdate({ schedule: "Daily 14:00 IST", retentionDays: 14 })).toMatchObject({
      schedule: "Daily 14:00 IST",
      retentionDays: 14,
    });
  });

  it("allocates the next in-memory backup code and parses stored jobs", () => {
    expect(nextMemoryJobCode([job()])).toBe("BKP-000002");
    expect(parseBackupJobs([{ id: "BKP-000001", kind: "backup", status: "Succeeded" }])).toHaveLength(1);
    expect(parseBackupJobs([{ id: "broken" }])).toEqual([]);
  });

  it("schedules the next IST backup window", () => {
    expect(nextBackupRun("Daily 02:00 IST", new Date("2026-12-16T12:10:00.000Z"))).toBe(
      "2026-12-17T02:00:00+05:30",
    );
  });
});
