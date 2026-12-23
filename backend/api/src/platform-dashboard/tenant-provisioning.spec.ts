import { describe, expect, it } from "vitest";
import type { PlatformTenantRecord } from "./dashboard-report.js";
import {
  fallbackProvisioningJobs,
  formatProvisioningJobCode,
  parseProvisioningJobs,
  parseProvisioningRetry,
  provisioningDurationLabel,
  provisioningJobStatusLabel,
  provisioningJobTypeLabel,
} from "./tenant-provisioning.js";

const tenant: PlatformTenantRecord = {
  id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000271",
  subscriptionCode: "SUB-000001",
  name: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  status: "active",
  planName: "Starter",
  billingInterval: "monthly",
  ownerName: "QA Admin Retest",
  ownerEmail: "qa.clinic.1524@example.test",
  monthlyAmountMinor: 149900,
  renewalAt: "2027-01-14T00:00:00.000Z",
  createdAt: "2026-12-14T09:55:31.750Z",
  industry: null,
  adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
  adminName: "QA Admin Retest",
  adminEmail: "qa.clinic.1524@example.test",
};

describe("tenant provisioning jobs", () => {
  it("parses stored provisioning jobs and rejects malformed rows", () => {
    expect(
      parseProvisioningJobs([
        {
          id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
          jobCode: "JOB-000007",
          tenantId: tenant.id,
          company: tenant.name,
          slug: tenant.slug,
          jobType: "first_password_change",
          status: "waiting",
          attempts: 1,
          maxAttempts: 3,
          queuedAt: tenant.createdAt,
          startedAt: tenant.createdAt,
          finishedAt: null,
          error: "Waiting for the tenant administrator to change the temporary password.",
          updatedAt: tenant.createdAt,
        },
        { id: "bad" },
      ]),
    ).toEqual([
      expect.objectContaining({
        jobCode: "JOB-000007",
        jobType: "first_password_change",
        status: "waiting",
        company: "QA Clinic 1524",
      }),
    ]);
  });

  it("builds fallback jobs from stored tenants when the jobs table is unavailable", () => {
    expect(formatProvisioningJobCode(1)).toBe("JOB-000001");
    expect(fallbackProvisioningJobs([tenant], [{ tenantId: tenant.id, mustChangePassword: false }])).toEqual([
      expect.objectContaining({ id: "JOB-000001", jobCode: "JOB-000001", jobType: "register_company", status: "completed" }),
      expect.objectContaining({ id: "JOB-000002", jobCode: "JOB-000002", jobType: "create_administrator", status: "completed" }),
      expect.objectContaining({
        id: "JOB-000003",
        jobCode: "JOB-000003",
        jobType: "first_password_change",
        status: "completed",
      }),
      expect.objectContaining({
        id: "JOB-000004",
        jobCode: "JOB-000004",
        jobType: "activate_workspace",
        status: "completed",
      }),
    ]);
    expect(
      fallbackProvisioningJobs(
        [{ ...tenant, status: "provisioning" }],
        [{ tenantId: tenant.id, mustChangePassword: true }],
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ jobType: "first_password_change", status: "waiting", jobCode: "JOB-000003" }),
        expect.objectContaining({ jobType: "activate_workspace", status: "queued", jobCode: "JOB-000004" }),
      ]),
    );
  });

  it("labels job types, statuses, durations, and retry payloads", () => {
    expect(provisioningJobTypeLabel("activate_workspace")).toBe("Activate workspace");
    expect(provisioningJobStatusLabel("waiting")).toBe("Waiting");
    expect(provisioningDurationLabel("2026-12-14T09:55:31.750Z", "2026-12-14T09:56:01.750Z")).toBe("30s");
    expect(
      parseProvisioningRetry({
        id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
        status: "completed",
        attempts: 2,
        error: null,
        finishedAt: "2026-12-14T10:00:00.000Z",
        updatedAt: "2026-12-14T10:00:00.000Z",
      }),
    ).toEqual(
      expect.objectContaining({
        status: "completed",
        attempts: 2,
      }),
    );
  });
});
