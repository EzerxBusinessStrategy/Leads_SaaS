import type { PlatformRow } from "./data";
import { formatIstDateTime } from "./usage-directory";

export type BackupSeverity = "healthy" | "warning" | "severe";

export type PlatformBackupRecord = {
  id: string;
  kind: string;
  backup: string;
  scope: string;
  status: string;
  severity: BackupSeverity;
  retentionDays: number;
  recovery: string;
  checksum: string;
  sizeBytes: number;
  source: string;
  issue: string;
  actor: string;
  createdAt: string;
  hasArtifact: boolean;
  count: number | null;
};

export type PlatformBackupSummary = {
  recoveryReady: string;
  lastSuccessfulBackup: string | null;
  nextScheduled: string | null;
  retentionDays: number;
  rpoHours: number;
  rtoHours: number;
  failedJobs: number;
  persisted: boolean;
  issue: string;
};

export type PlatformBackupPolicy = {
  schedule: string;
  retentionDays: number;
  rpoHours: number;
  rtoHours: number;
};

export type PlatformBackupReport = {
  summary: PlatformBackupSummary;
  policy: PlatformBackupPolicy;
  records: PlatformBackupRecord[];
};

export function parsePlatformBackupReport(value: unknown): PlatformBackupReport {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return emptyBackupReport();
  }
  const payload = value as Record<string, unknown>;
  return {
    summary: readSummary(payload.summary),
    policy: readPolicy(payload.policy),
    records: Array.isArray(payload.records)
      ? payload.records.flatMap((entry) => {
          const record = readBackupRecord(entry);
          return record ? [record] : [];
        })
      : [],
  };
}

export function backupDirectoryRow(record: PlatformBackupRecord): PlatformRow {
  return {
    id: record.id,
    backup: record.backup,
    kind: kindLabel(record.kind),
    created: record.createdAt ? formatIstDateTime(record.createdAt) : "—",
    scope: record.scope,
    status: record.status,
    severity: severityLabel(record.severity),
    retention: `${record.retentionDays} days`,
    recovery: record.recovery,
    checksum: record.checksum ? record.checksum.slice(0, 12) : "—",
    size: formatBytes(record.sizeBytes),
    source: record.source,
    issue: record.issue,
    actor: record.actor,
    hasArtifact: record.hasArtifact ? "yes" : "no",
    count: record.count === null ? "—" : String(record.count),
  };
}

export function formatBackupInstant(value: string | null) {
  return value ? formatIstDateTime(value) : "—";
}

export function formatBackupInstantParts(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: value, time: "" };
  return {
    date: new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(date),
    time: `${new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(date)} IST`,
  };
}

function emptyBackupReport(): PlatformBackupReport {
  return {
    summary: {
      recoveryReady: "Unavailable",
      lastSuccessfulBackup: null,
      nextScheduled: null,
      retentionDays: 30,
      rpoHours: 24,
      rtoHours: 4,
      failedJobs: 0,
      persisted: false,
      issue: "Backup records are unavailable.",
    },
    policy: { schedule: "Daily 02:00 IST", retentionDays: 30, rpoHours: 24, rtoHours: 4 },
    records: [],
  };
}

function readSummary(value: unknown): PlatformBackupSummary {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyBackupReport().summary;
  const row = value as Record<string, unknown>;
  return {
    recoveryReady: typeof row.recoveryReady === "string" ? row.recoveryReady : "Unavailable",
    lastSuccessfulBackup: typeof row.lastSuccessfulBackup === "string" ? row.lastSuccessfulBackup : null,
    nextScheduled: typeof row.nextScheduled === "string" ? row.nextScheduled : null,
    retentionDays: readInt(row.retentionDays, 30),
    rpoHours: readInt(row.rpoHours, 24),
    rtoHours: readInt(row.rtoHours, 4),
    failedJobs: readInt(row.failedJobs, 0),
    persisted: row.persisted === true,
    issue: typeof row.issue === "string" && row.issue.trim() ? row.issue : "None",
  };
}

function readPolicy(value: unknown): PlatformBackupPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyBackupReport().policy;
  const row = value as Record<string, unknown>;
  return {
    schedule: typeof row.schedule === "string" ? row.schedule : "Daily 02:00 IST",
    retentionDays: readInt(row.retentionDays, 30),
    rpoHours: readInt(row.rpoHours, 24),
    rtoHours: readInt(row.rtoHours, 4),
  };
}

function readBackupRecord(value: unknown): PlatformBackupRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !row.id.trim()) return null;
  if (typeof row.backup !== "string" || !row.backup.trim()) return null;
  const severity = row.severity === "healthy" || row.severity === "warning" || row.severity === "severe"
    ? row.severity
    : "warning";
  return {
    id: row.id,
    kind: typeof row.kind === "string" ? row.kind : "backup",
    backup: row.backup,
    scope: typeof row.scope === "string" ? row.scope : "Platform catalog",
    status: typeof row.status === "string" ? row.status : "Degraded",
    severity,
    retentionDays: readInt(row.retentionDays, 30),
    recovery: typeof row.recovery === "string" ? row.recovery : "Not verified",
    checksum: typeof row.checksum === "string" ? row.checksum : "",
    sizeBytes: readInt(row.sizeBytes, 0),
    source: typeof row.source === "string" ? row.source : "Live platform snapshot",
    issue: typeof row.issue === "string" && row.issue.trim() ? row.issue : "None",
    actor: typeof row.actor === "string" ? row.actor : "Super Admin",
    createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
    hasArtifact: row.hasArtifact === true,
    count: typeof row.count === "number" && Number.isFinite(row.count) ? row.count : null,
  };
}

function kindLabel(kind: string) {
  switch (kind) {
    case "scope":
      return "Recovery scope";
    case "backup":
      return "Backup job";
    case "restore_drill":
      return "Restore drill";
    case "restore_request":
      return "Restore request";
    case "verification":
      return "Verification";
    default:
      return kind;
  }
}

function severityLabel(severity: BackupSeverity) {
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

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function readInt(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}
