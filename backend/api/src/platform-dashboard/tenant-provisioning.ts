import type { PlatformTenantRecord } from "./dashboard-report.js";

export const provisioningJobTypes = [
  "register_company",
  "create_administrator",
  "first_password_change",
  "activate_workspace",
] as const;

export type ProvisioningJobType = (typeof provisioningJobTypes)[number];

export const provisioningJobStatuses = ["queued", "running", "waiting", "completed", "failed"] as const;

export type ProvisioningJobStatus = (typeof provisioningJobStatuses)[number];

export type ProvisioningJobRecord = {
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

const jobTypeSet = new Set<string>(provisioningJobTypes);
const statusSet = new Set<string>(provisioningJobStatuses);
const jobCodePattern = /^JOB-[0-9]{6,}$/;
const jobTypeRank = new Map(provisioningJobTypes.map((jobType, index) => [jobType, index]));

export function formatProvisioningJobCode(sequenceNumber: number) {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new RangeError("Provisioning job sequence must be a positive integer.");
  }
  return `JOB-${String(sequenceNumber).padStart(6, "0")}`;
}

export function isProvisioningJobCode(value: string) {
  return jobCodePattern.test(value);
}

export function parseProvisioningJobs(value: unknown): ProvisioningJobRecord[] {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(payload)) return [];
  const seen = new Set<string>();
  return payload.flatMap((entry) => {
    const job = readJob(entry);
    if (!job || seen.has(job.id)) return [];
    seen.add(job.id);
    return [job];
  });
}

export function parseProvisioningRetry(value: unknown) {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.status !== "string" || !statusSet.has(row.status)) return null;
  const attempts = readCount(row.attempts);
  if (attempts === null || attempts < 1) return null;
  const error = row.error === undefined || row.error === null ? null : row.error;
  if (error !== null && (typeof error !== "string" || error.length > 240)) return null;
  const finishedAt = row.finishedAt === undefined || row.finishedAt === null ? null : row.finishedAt;
  if (finishedAt !== null && typeof finishedAt !== "string") return null;
  if (typeof row.updatedAt !== "string") return null;
  return {
    id: row.id,
    status: row.status as ProvisioningJobStatus,
    attempts,
    error,
    finishedAt,
    updatedAt: row.updatedAt,
  };
}

export type ProvisioningPasswordFlag = {
  tenantId: string;
  mustChangePassword: boolean;
};

export function fallbackProvisioningJobs(
  records: PlatformTenantRecord[],
  passwordFlags: ProvisioningPasswordFlag[] = [],
): ProvisioningJobRecord[] {
  const passwordByTenant = new Map(passwordFlags.map((flag) => [flag.tenantId, flag.mustChangePassword]));
  const ordered = records.slice().sort((left, right) => {
    const created = left.createdAt.localeCompare(right.createdAt);
    return created !== 0 ? created : left.id.localeCompare(right.id);
  });
  let sequence = 0;
  return ordered.flatMap((record) => {
    const registeredAt = record.createdAt;
    const mustChangePassword = passwordByTenant.get(record.id) ?? record.status === "provisioning";
    const passwordStatus: ProvisioningJobStatus = mustChangePassword ? "waiting" : "completed";
    const activateStatus: ProvisioningJobStatus =
      record.status === "provisioning"
        ? mustChangePassword
          ? "queued"
          : "running"
        : record.status === "suspended"
          ? "failed"
          : "completed";
    const passwordFinished = passwordStatus === "completed" ? registeredAt : null;
    const activateFinished = activateStatus === "completed" ? registeredAt : null;
    const activateError =
      activateStatus === "failed" ? "Company workspace is suspended before activation finished." : null;
    const passwordError =
      passwordStatus === "waiting"
        ? "Waiting for the tenant administrator to change the temporary password."
        : null;
    const jobs: Array<Omit<ProvisioningJobRecord, "id" | "jobCode">> = [
      {
        tenantId: record.id,
        company: record.name,
        slug: record.slug,
        jobType: "register_company",
        status: "completed",
        attempts: 1,
        maxAttempts: 3,
        queuedAt: registeredAt,
        startedAt: registeredAt,
        finishedAt: registeredAt,
        error: null,
        updatedAt: registeredAt,
      },
      {
        tenantId: record.id,
        company: record.name,
        slug: record.slug,
        jobType: "create_administrator",
        status: "completed",
        attempts: 1,
        maxAttempts: 3,
        queuedAt: registeredAt,
        startedAt: registeredAt,
        finishedAt: registeredAt,
        error: null,
        updatedAt: registeredAt,
      },
      {
        tenantId: record.id,
        company: record.name,
        slug: record.slug,
        jobType: "first_password_change",
        status: passwordStatus,
        attempts: 1,
        maxAttempts: 3,
        queuedAt: registeredAt,
        startedAt: registeredAt,
        finishedAt: passwordFinished,
        error: passwordError,
        updatedAt: registeredAt,
      },
      {
        tenantId: record.id,
        company: record.name,
        slug: record.slug,
        jobType: "activate_workspace",
        status: activateStatus,
        attempts: 1,
        maxAttempts: 3,
        queuedAt: registeredAt,
        startedAt: activateStatus === "queued" ? null : registeredAt,
        finishedAt: activateFinished,
        error: activateError,
        updatedAt: registeredAt,
      },
    ];
    return jobs
      .slice()
      .sort((left, right) => (jobTypeRank.get(left.jobType) ?? 0) - (jobTypeRank.get(right.jobType) ?? 0))
      .map((job) => {
        sequence += 1;
        const jobCode = formatProvisioningJobCode(sequence);
        return {
          ...job,
          id: jobCode,
          jobCode,
        };
      });
  });
}

export function provisioningJobTypeLabel(jobType: ProvisioningJobType) {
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

export function provisioningJobStatusLabel(status: ProvisioningJobStatus) {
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

export function provisioningDurationLabel(queuedAt: string, finishedAt: string | null, now = new Date()) {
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

function readJob(value: unknown): ProvisioningJobRecord | null {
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
  if (typeof row.jobType !== "string" || !jobTypeSet.has(row.jobType)) return null;
  if (typeof row.status !== "string" || !statusSet.has(row.status)) return null;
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

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
