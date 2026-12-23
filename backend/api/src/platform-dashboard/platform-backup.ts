import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingDatabaseObject } from "./platform-health.js";
import type { PlatformTenantRecord } from "./dashboard-report.js";

export type BackupKind = "backup" | "restore_drill" | "restore_request" | "verification" | "scope";
export type BackupStatus = "Succeeded" | "Failed" | "Running" | "Verified" | "Mismatch" | "Blocked" | "Healthy" | "Degraded" | "Down";
export type BackupSeverity = "healthy" | "warning" | "severe";
export type BackupSchedule = "Daily 02:00 IST" | "Daily 14:00 IST" | "Weekly Sunday 02:00 IST";

export type BackupPolicy = {
  schedule: BackupSchedule;
  retentionDays: number;
  rpoHours: number;
  rtoHours: number;
  updatedAt: string | null;
};

export type BackupJobRecord = {
  id: string;
  kind: Exclude<BackupKind, "scope">;
  backup: string;
  scope: string;
  status: Exclude<BackupStatus, "Healthy" | "Degraded" | "Down">;
  severity: BackupSeverity;
  retentionDays: number;
  recovery: string;
  checksum: string;
  sizeBytes: number;
  source: string;
  issue: string;
  actor: string;
  scheduledSlot: string;
  createdAt: string;
  finishedAt: string | null;
  hasArtifact: boolean;
  artifact?: unknown;
};

export type BackupScopeRecord = {
  id: string;
  kind: "scope";
  backup: string;
  scope: string;
  status: "Healthy" | "Degraded" | "Down";
  severity: BackupSeverity;
  retentionDays: number;
  recovery: string;
  checksum: string;
  sizeBytes: number;
  source: string;
  issue: string;
  actor: string;
  createdAt: string;
  hasArtifact: false;
  count: number | null;
};

export type BackupDirectoryRecord = BackupJobRecord | BackupScopeRecord;

export type BackupSummary = {
  recoveryReady: "Ready" | "Degraded" | "Unavailable";
  lastSuccessfulBackup: string | null;
  nextScheduled: string | null;
  retentionDays: number;
  rpoHours: number;
  rtoHours: number;
  failedJobs: number;
  persisted: boolean;
  issue: string;
};

export type BackupReport = {
  summary: BackupSummary;
  policy: BackupPolicy;
  records: BackupDirectoryRecord[];
};

export type BackupSnapshot = {
  collectedAt: string;
  tenants: Array<{
    id: string;
    tenantCode: string | null;
    subscriptionCode: string | null;
    name: string;
    slug: string;
    status: string;
    planName: string;
    billingInterval: string;
    monthlyAmountMinor: number;
    renewalAt: string | null;
    createdAt: string;
  }>;
  plans: Array<{ name: string; active: boolean | null }>;
  invoices: Array<{ number: string; companyId: string; status: string; totalMinor: number }>;
  payments: Array<{ id: string; invoice: string; status: string; amountMinor: number }>;
  usage: Array<{ tenantId: string; storageBytes: number; emailsSent: number; apiRequests: number }>;
  buckets: Array<{ id: string; name: string; public: boolean }>;
  authUsers: number | null;
  counts: {
    tenants: number;
    plans: number;
    invoices: number;
    payments: number;
    usage: number;
    buckets: number;
    authUsers: number | null;
  };
};

export const defaultBackupPolicy: BackupPolicy = {
  schedule: "Daily 02:00 IST",
  retentionDays: 30,
  rpoHours: 24,
  rtoHours: 4,
  updatedAt: null,
};

const schedules = new Set<BackupSchedule>(["Daily 02:00 IST", "Daily 14:00 IST", "Weekly Sunday 02:00 IST"]);
const jobStatuses = new Set(["Succeeded", "Failed", "Running", "Verified", "Mismatch", "Blocked"]);
const jobKinds = new Set(["backup", "restore_drill", "restore_request", "verification"]);

export function checksumSnapshot(snapshot: BackupSnapshot) {
  return createHash("sha256").update(canonicalJson(snapshot)).digest("hex");
}

export function snapshotSize(snapshot: BackupSnapshot) {
  return Buffer.byteLength(canonicalJson(snapshot), "utf8");
}

export function parseBackupPolicy(value: unknown): BackupPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ...defaultBackupPolicy };
  const row = value as Record<string, unknown>;
  const schedule = typeof row.schedule === "string" && schedules.has(row.schedule as BackupSchedule)
    ? (row.schedule as BackupSchedule)
    : defaultBackupPolicy.schedule;
  return {
    schedule,
    retentionDays: readBoundedInt(row.retentionDays, 7, 365, defaultBackupPolicy.retentionDays),
    rpoHours: readBoundedInt(row.rpoHours, 1, 168, defaultBackupPolicy.rpoHours),
    rtoHours: readBoundedInt(row.rtoHours, 1, 72, defaultBackupPolicy.rtoHours),
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
  };
}

export function readBackupPolicyUpdate(body: Record<string, unknown>) {
  if (body.schedule !== undefined && (typeof body.schedule !== "string" || !schedules.has(body.schedule as BackupSchedule))) {
    return "Choose Daily 02:00 IST, Daily 14:00 IST, or Weekly Sunday 02:00 IST.";
  }
  if (body.retentionDays !== undefined && !isBoundedInt(body.retentionDays, 7, 365)) {
    return "Retention must be between 7 and 365 days.";
  }
  if (body.rpoHours !== undefined && !isBoundedInt(body.rpoHours, 1, 168)) {
    return "RPO must be between 1 and 168 hours.";
  }
  if (body.rtoHours !== undefined && !isBoundedInt(body.rtoHours, 1, 72)) {
    return "RTO must be between 1 and 72 hours.";
  }
  return parseBackupPolicy({
    schedule: body.schedule ?? defaultBackupPolicy.schedule,
    retentionDays: body.retentionDays ?? defaultBackupPolicy.retentionDays,
    rpoHours: body.rpoHours ?? defaultBackupPolicy.rpoHours,
    rtoHours: body.rtoHours ?? defaultBackupPolicy.rtoHours,
  });
}

export function parseBackupJob(value: unknown): BackupJobRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !row.id.trim()) return null;
  const kind = typeof row.kind === "string" && jobKinds.has(row.kind) ? (row.kind as BackupJobRecord["kind"]) : null;
  const status = typeof row.status === "string" && jobStatuses.has(row.status)
    ? (row.status as BackupJobRecord["status"])
    : null;
  if (!kind || !status) return null;
  const severity = row.severity === "healthy" || row.severity === "warning" || row.severity === "severe"
    ? row.severity
    : statusSeverity(status);
  return {
    id: row.id,
    kind,
    backup: typeof row.backup === "string" && row.backup.trim() ? row.backup : "Platform catalog backup",
    scope: typeof row.scope === "string" && row.scope.trim() ? row.scope : "Platform catalog",
    status,
    severity,
    retentionDays: readBoundedInt(row.retentionDays, 7, 365, 30),
    recovery: typeof row.recovery === "string" && row.recovery.trim() ? row.recovery : "Not verified",
    checksum: typeof row.checksum === "string" ? row.checksum : "",
    sizeBytes: typeof row.sizeBytes === "number" && Number.isFinite(row.sizeBytes) && row.sizeBytes >= 0
      ? Math.round(row.sizeBytes)
      : 0,
    source: typeof row.source === "string" && row.source.trim() ? row.source : "Live platform snapshot",
    issue: typeof row.issue === "string" && row.issue.trim() ? row.issue : "None",
    actor: typeof row.actor === "string" && row.actor.trim() ? row.actor : "Super Admin",
    scheduledSlot: typeof row.scheduledSlot === "string" ? row.scheduledSlot : "",
    createdAt: typeof row.createdAt === "string" ? row.createdAt : new Date().toISOString(),
    finishedAt: typeof row.finishedAt === "string" ? row.finishedAt : null,
    hasArtifact: row.hasArtifact === true || Boolean(row.artifact),
    ...(row.artifact !== undefined ? { artifact: row.artifact } : {}),
  };
}

export function parseBackupJobs(value: unknown): BackupJobRecord[] {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((entry) => {
    const job = parseBackupJob(entry);
    return job ? [job] : [];
  });
}

export function nextMemoryJobCode(existing: BackupJobRecord[]) {
  const numbers = existing.flatMap((job) => {
    const match = /^BKP-(\d{6})$/.exec(job.id);
    return match ? [Number(match[1])] : [];
  });
  const next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  return `BKP-${String(next).padStart(6, "0")}`;
}

export function buildBackupReport(input: {
  scopes: BackupScopeRecord[];
  jobs: BackupJobRecord[];
  policy: BackupPolicy;
  persisted: boolean;
  now?: Date;
}): BackupReport {
  const now = input.now ?? new Date();
  const records: BackupDirectoryRecord[] = [...input.scopes, ...input.jobs];
  const successful = input.jobs
    .filter((job) => job.kind === "backup" && (job.status === "Succeeded" || job.status === "Verified"))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const failedJobs = input.jobs.filter((job) => job.status === "Failed" || job.status === "Mismatch").length;
  const severeScope = input.scopes.some((scope) => scope.severity === "severe");
  const warningScope = input.scopes.some((scope) => scope.severity === "warning");
  const recoveryReady = severeScope ? "Unavailable" : warningScope || !successful.length ? "Degraded" : "Ready";
  const issue = severeScope
    ? "One or more live recovery scopes are down. Create a backup after those checks recover."
    : !input.persisted
      ? "Backup job history is stored in API memory until migration 0018 is applied. Live recovery scopes still come from the hosted database."
      : successful.length
        ? "None"
        : "No successful platform backup is stored yet. Create a backup to produce the first recovery point.";
  return {
    summary: {
      recoveryReady,
      lastSuccessfulBackup: successful[0]?.createdAt ?? null,
      nextScheduled: nextBackupRun(input.policy.schedule, now),
      retentionDays: input.policy.retentionDays,
      rpoHours: input.policy.rpoHours,
      rtoHours: input.policy.rtoHours,
      failedJobs,
      persisted: input.persisted,
      issue,
    },
    policy: input.policy,
    records,
  };
}

export function nextBackupRun(schedule: BackupSchedule, now = new Date()) {
  const parts = istParts(now);
  const targetHour = schedule === "Daily 14:00 IST" ? 14 : 2;
  const weekly = schedule === "Weekly Sunday 02:00 IST";
  let year = Number(parts.year);
  let month = Number(parts.month);
  let day = Number(parts.day);
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const shouldAdvance = weekly
    ? parts.weekday !== "Sun" || minutes >= targetHour * 60
    : minutes >= targetHour * 60;
  if (weekly) {
    const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    const daysUntilSunday = shouldAdvance ? (7 - weekdayIndex) % 7 || 7 : (7 - weekdayIndex) % 7;
    const advanced = addIstDays(year, month, day, daysUntilSunday === 0 && !shouldAdvance ? 0 : daysUntilSunday);
    year = advanced.year;
    month = advanced.month;
    day = advanced.day;
  } else if (shouldAdvance) {
    const advanced = addIstDays(year, month, day, 1);
    year = advanced.year;
    month = advanced.month;
    day = advanced.day;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(targetHour).padStart(2, "0")}:00:00+05:30`;
}

export function compareSnapshots(current: BackupSnapshot, stored: BackupSnapshot) {
  const differences: string[] = [];
  const keys = ["tenants", "plans", "invoices", "payments", "usage", "buckets"] as const;
  for (const key of keys) {
    if (current.counts[key] !== stored.counts[key]) {
      differences.push(`${labelCount(key)} changed from ${stored.counts[key]} to ${current.counts[key]}.`);
    }
  }
  if ((current.counts.authUsers ?? null) !== (stored.counts.authUsers ?? null)) {
    differences.push(
      `Auth identities changed from ${stored.counts.authUsers ?? "unavailable"} to ${current.counts.authUsers ?? "unavailable"}.`,
    );
  }
  return differences;
}

export function readStoredSnapshot(value: unknown): BackupSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.collectedAt !== "string" || !row.counts || typeof row.counts !== "object") return null;
  return row as BackupSnapshot;
}

export async function collectBackupSnapshot(input: {
  admin: SupabaseClient;
  listTenants: () => Promise<PlatformTenantRecord[]>;
  listPlans: () => Promise<Array<{ name: string; active?: boolean }>>;
  listInvoices: () => Promise<Array<{ number: string; companyId: string; status: string; totalMinor: number }>>;
  listPayments: () => Promise<Array<{ id: string; invoice: string; status: string; amountMinor: number }>>;
  listUsage: () => Promise<Array<{ tenantId: string; storageBytes: number; emailsSent: number; apiRequests: number }>>;
}): Promise<{ snapshot: BackupSnapshot; scopes: BackupScopeRecord[]; issues: string[] }> {
  const collectedAt = new Date().toISOString();
  const issues: string[] = [];
  const tenants = await readScope("Company catalog", input.listTenants, issues);
  const plans = await readScope("Plan catalog", input.listPlans, issues);
  const invoices = await readScope("Platform invoices", input.listInvoices, issues);
  const payments = await readScope("Platform payments", input.listPayments, issues);
  const usage = await readScope("Usage meters", input.listUsage, issues);
  const buckets = await readStorageBuckets(input.admin, issues);
  const authUsers = await readAuthCount(input.admin, issues);

  const snapshot: BackupSnapshot = {
    collectedAt,
    tenants: (tenants.value ?? []).map((tenant) => ({
      id: tenant.id,
      tenantCode: tenant.tenantCode,
      subscriptionCode: tenant.subscriptionCode,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      planName: tenant.planName,
      billingInterval: tenant.billingInterval,
      monthlyAmountMinor: tenant.monthlyAmountMinor,
      renewalAt: tenant.renewalAt,
      createdAt: tenant.createdAt,
    })),
    plans: (plans.value ?? []).map((plan) => ({ name: plan.name, active: plan.active ?? null })),
    invoices: invoices.value ?? [],
    payments: payments.value ?? [],
    usage: usage.value ?? [],
    buckets: buckets.value ?? [],
    authUsers: authUsers.value,
    counts: {
      tenants: tenants.value?.length ?? 0,
      plans: plans.value?.length ?? 0,
      invoices: invoices.value?.length ?? 0,
      payments: payments.value?.length ?? 0,
      usage: usage.value?.length ?? 0,
      buckets: buckets.value?.length ?? 0,
      authUsers: authUsers.value,
    },
  };

  const scopes: BackupScopeRecord[] = [
    scopeRecord("scope-postgresql", "PostgreSQL company catalog", "Managed PostgreSQL", tenants, collectedAt, snapshot.counts.tenants),
    scopeRecord("scope-plans", "Plan catalog", "Platform catalog", plans, collectedAt, snapshot.counts.plans),
    scopeRecord("scope-invoices", "Platform invoices", "Platform billing", invoices, collectedAt, snapshot.counts.invoices),
    scopeRecord("scope-payments", "Platform payments", "Platform billing", payments, collectedAt, snapshot.counts.payments),
    scopeRecord("scope-usage", "Usage meters", "Platform usage", usage, collectedAt, snapshot.counts.usage),
    scopeRecord("scope-storage", "Object storage buckets", "Object storage", buckets, collectedAt, snapshot.counts.buckets),
    {
      id: "scope-auth",
      kind: "scope",
      backup: "Auth identity directory",
      scope: "Auth",
      status: authUsers.ok ? "Healthy" : "Down",
      severity: authUsers.ok ? "healthy" : "severe",
      retentionDays: 30,
      recovery: authUsers.ok ? "Ready" : "Unavailable",
      checksum: "",
      sizeBytes: 0,
      source: "Auth admin listUsers",
      issue: authUsers.ok ? "None" : authUsers.issue,
      actor: "Live check",
      createdAt: collectedAt,
      hasArtifact: false,
      count: authUsers.value,
    },
    {
      id: "scope-pitr",
      kind: "scope",
      backup: "Managed PostgreSQL point-in-time recovery",
      scope: "Managed PostgreSQL",
      status: "Degraded",
      severity: "warning",
      retentionDays: 30,
      recovery: "Not verified",
      checksum: "",
      sizeBytes: 0,
      source: "Hosted database credentials",
      issue:
        "Hosted point-in-time recovery status is not exposed by the current database credentials. Logical platform backups are the recovery evidence available in this console.",
      actor: "Live check",
      createdAt: collectedAt,
      hasArtifact: false,
      count: null,
    },
  ];

  return { snapshot, scopes, issues };
}

export function persistenceScope(input: {
  persisted: boolean;
  collectedAt: string;
  issue: string;
}): BackupScopeRecord {
  return {
    id: "scope-job-store",
    kind: "scope",
    backup: "Backup job history",
    scope: "Platform operations",
    status: input.persisted ? "Healthy" : "Degraded",
    severity: input.persisted ? "healthy" : "warning",
    retentionDays: 30,
    recovery: input.persisted ? "Ready" : "Limited",
    checksum: "",
    sizeBytes: 0,
    source: "RPC platform_list_backup_jobs",
    issue: input.persisted ? "None" : input.issue,
    actor: "Live check",
    createdAt: input.collectedAt,
    hasArtifact: false,
    count: null,
  };
}

export function missingBackupStore(error: { code?: string; message?: string } | null) {
  return isMissingDatabaseObject(error);
}

function scopeRecord(
  id: string,
  backup: string,
  scope: string,
  result: { ok: boolean; issue: string },
  collectedAt: string,
  count: number,
): BackupScopeRecord {
  return {
    id,
    kind: "scope",
    backup,
    scope,
    status: result.ok ? "Healthy" : "Down",
    severity: result.ok ? "healthy" : "severe",
    retentionDays: 30,
    recovery: result.ok ? "Ready" : "Unavailable",
    checksum: "",
    sizeBytes: 0,
    source: "Live platform read",
    issue: result.ok ? "None" : result.issue,
    actor: "Live check",
    createdAt: collectedAt,
    hasArtifact: false,
    count,
  };
}

async function readScope<T>(
  label: string,
  reader: () => Promise<T>,
  issues: string[],
): Promise<{ ok: boolean; value: T | null; issue: string }> {
  try {
    return { ok: true, value: await reader(), issue: "None" };
  } catch {
    const issue = `${label} could not be read from the platform database.`;
    issues.push(issue);
    return { ok: false, value: null, issue };
  }
}

async function readStorageBuckets(admin: SupabaseClient, issues: string[]) {
  try {
    const { data, error } = await admin.storage.listBuckets();
    if (error || !Array.isArray(data)) {
      const issue = "Object storage buckets could not be listed. Storage recovery evidence is incomplete.";
      issues.push(issue);
      return { ok: false, value: null, issue };
    }
    return {
      ok: true,
      value: data.flatMap((bucket) => {
        if (!bucket || typeof bucket !== "object") return [];
        const id = typeof bucket.id === "string" ? bucket.id : typeof bucket.name === "string" ? bucket.name : "";
        const name = typeof bucket.name === "string" ? bucket.name : id;
        if (!id || !name) return [];
        return [{ id, name, public: bucket.public === true }];
      }),
      issue: "None",
    };
  } catch {
    const issue = "Object storage buckets could not be listed. Storage recovery evidence is incomplete.";
    issues.push(issue);
    return { ok: false, value: null, issue };
  }
}

async function readAuthCount(admin: SupabaseClient, issues: string[]) {
  try {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (error || !data) {
      const issue = "Auth identities could not be counted. Identity recovery evidence is incomplete.";
      issues.push(issue);
      return { ok: false, value: null, issue };
    }
    const total = "total" in data && typeof data.total === "number" ? data.total : data.users.length;
    return { ok: true, value: total, issue: "None" };
  } catch {
    const issue = "Auth identities could not be counted. Identity recovery evidence is incomplete.";
    issues.push(issue);
    return { ok: false, value: null, issue };
  }
}

function statusSeverity(status: BackupJobRecord["status"]): BackupSeverity {
  switch (status) {
    case "Succeeded":
    case "Verified":
      return "healthy";
    case "Running":
    case "Blocked":
    case "Mismatch":
      return "warning";
    case "Failed":
      return "severe";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function canonicalJson(value: unknown) {
  return JSON.stringify(value);
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function readBoundedInt(value: unknown, min: number, max: number, fallback: number) {
  return isBoundedInt(value, min, max) ? Number(value) : fallback;
}

function isBoundedInt(value: unknown, min: number, max: number) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= min && parsed <= max;
}

function labelCount(key: "tenants" | "plans" | "invoices" | "payments" | "usage" | "buckets") {
  switch (key) {
    case "tenants":
      return "Company records";
    case "plans":
      return "Plans";
    case "invoices":
      return "Invoices";
    case "payments":
      return "Payments";
    case "usage":
      return "Usage meters";
    case "buckets":
      return "Storage buckets";
    default: {
      const exhaustive: never = key;
      return exhaustive;
    }
  }
}

function istParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    weekday: value("weekday"),
  };
}

function addIstDays(year: number, month: number, day: number, days: number) {
  const utc = Date.UTC(year, month - 1, day + days);
  const next = new Date(utc);
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}
