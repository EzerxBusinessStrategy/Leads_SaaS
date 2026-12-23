import type { PlatformRow } from "./data";

export type ProvisioningJobType =
  | "register_company"
  | "create_administrator"
  | "first_password_change"
  | "activate_workspace";

export type ProvisioningJobStatus = "queued" | "running" | "waiting" | "completed" | "failed";

export type PlatformProvisioningJob = {
  id: string;
  jobCode: string;
  tenantId: string;
  company: string;
  slug: string;
  jobType: ProvisioningJobType;
  status: ProvisioningJobStatus;
  attempts: number;
  maxAttempts: number;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  updatedAt: string;
};

const jobCodePattern = /^JOB-[0-9]{6,}$/;

export function isProvisioningJobCode(value: string) {
  return jobCodePattern.test(value);
}

const jobTypes = new Set([
  "register_company",
  "create_administrator",
  "first_password_change",
  "activate_workspace",
]);
const statuses = new Set(["queued", "running", "waiting", "completed", "failed"]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformProvisioningList(value: unknown): PlatformProvisioningJob[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const jobs = (value as { jobs?: unknown }).jobs;
  if (!Array.isArray(jobs)) return [];
  const seen = new Set<string>();
  return jobs.flatMap((entry) => {
    const job = readJob(entry);
    if (!job || seen.has(job.jobCode) || seen.has(job.id)) return [];
    seen.add(job.jobCode);
    seen.add(job.id);
    return [job];
  });
}

export function provisioningDirectoryRow(job: PlatformProvisioningJob): PlatformRow {
  return {
    id: job.jobCode,
    jobKey: job.id,
    type: jobTypeLabel(job.jobType),
    tenant: job.company,
    companyId: job.tenantId,
    slug: job.slug,
    state: statusLabel(job.status),
    attempts: `${job.attempts} / ${job.maxAttempts}`,
    attemptsCount: String(job.attempts),
    queued: formatIstDateTime(job.queuedAt),
    queuedDate: formatIstDateKey(job.queuedAt),
    duration: durationLabel(job.queuedAt, job.finishedAt),
    error: job.error ?? "—",
    jobType: job.jobType,
    statusKey: job.status,
    canRetry: job.status === "waiting" || job.status === "failed" ? "yes" : "no",
  };
}

export function jobTypeLabel(jobType: ProvisioningJobType) {
  switch (jobType) {
    case "register_company":
      return "Register company";
    case "create_administrator":
      return "Create administrator";
    case "first_password_change":
      return "First password change";
    case "activate_workspace":
      return "Activate workspace";
    default: {
      const exhaustive: never = jobType;
      return exhaustive;
    }
  }
}

export function statusLabel(status: ProvisioningJobStatus) {
  switch (status) {
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "waiting":
      return "Waiting";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function durationLabel(queuedAt: string, finishedAt: string | null, now = new Date()) {
  const start = Date.parse(queuedAt);
  if (Number.isNaN(start)) return "—";
  const end = finishedAt ? Date.parse(finishedAt) : now.getTime();
  if (Number.isNaN(end) || end < start) return "—";
  const seconds = Math.round((end - start) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes < 60) return remainder ? `${minutes}m ${remainder}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const minutePart = minutes % 60;
  return minutePart ? `${hours}h ${minutePart}m` : `${hours}h`;
}

function readJob(value: unknown): PlatformProvisioningJob | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.tenantId !== "string") return null;
  const jobCode =
    typeof row.jobCode === "string" && isProvisioningJobCode(row.jobCode)
      ? row.jobCode
      : isProvisioningJobCode(row.id)
        ? row.id
        : null;
  if (!jobCode) return null;
  if (typeof row.company !== "string" || typeof row.slug !== "string") return null;
  if (typeof row.jobType !== "string" || !jobTypes.has(row.jobType)) return null;
  if (typeof row.status !== "string" || !statuses.has(row.status)) return null;
  const attempts = readCount(row.attempts);
  const maxAttempts = readCount(row.maxAttempts);
  if (attempts === null || attempts < 1 || maxAttempts === null || maxAttempts < 1 || attempts > maxAttempts) {
    return null;
  }
  if (typeof row.queuedAt !== "string" || typeof row.updatedAt !== "string") return null;
  const startedAt = row.startedAt === undefined || row.startedAt === null ? null : row.startedAt;
  if (startedAt !== null && typeof startedAt !== "string") return null;
  const finishedAt = row.finishedAt === undefined || row.finishedAt === null ? null : row.finishedAt;
  if (finishedAt !== null && typeof finishedAt !== "string") return null;
  const error = row.error === undefined || row.error === null ? null : row.error;
  if (error !== null && (typeof error !== "string" || error.length > 240)) return null;
  return {
    id: row.id,
    jobCode,
    tenantId: row.tenantId,
    company: row.company,
    slug: row.slug,
    jobType: row.jobType as ProvisioningJobType,
    status: row.status as ProvisioningJobStatus,
    attempts,
    maxAttempts,
    queuedAt: row.queuedAt,
    startedAt,
    finishedAt,
    error,
    updatedAt: row.updatedAt,
  };
}

function readCount(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function formatIstDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: platformTimeZone,
  }).format(date);
}

function formatIstDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: platformTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
