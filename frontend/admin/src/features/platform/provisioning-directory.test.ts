import { describe, expect, it } from "vitest";
import { filterRows, filterSchemas } from "./filtering";
import {
  parsePlatformProvisioningList,
  provisioningDirectoryRow,
} from "./provisioning-directory";

const payload = {
  jobs: [
    {
      id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
      jobCode: "JOB-000003",
      tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
      company: "QA Clinic 1524",
      slug: "qa-clinic-1524",
      jobType: "first_password_change",
      status: "waiting",
      attempts: 1,
      maxAttempts: 3,
      queuedAt: "2026-12-14T09:55:31.750Z",
      startedAt: "2026-12-14T09:55:31.750Z",
      finishedAt: null,
      error: "Waiting for the tenant administrator to change the temporary password.",
      updatedAt: "2026-12-14T09:55:31.750Z",
    },
    {
      id: "JOB-000001",
      jobCode: "JOB-000001",
      tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
      company: "QA Clinic 1524",
      slug: "qa-clinic-1524",
      jobType: "register_company",
      status: "completed",
      attempts: 1,
      maxAttempts: 3,
      queuedAt: "2026-12-14T09:55:31.750Z",
      startedAt: "2026-12-14T09:55:31.750Z",
      finishedAt: "2026-12-14T09:55:31.750Z",
      error: null,
      updatedAt: "2026-12-14T09:55:31.750Z",
    },
    { id: "invalid" },
  ],
};

describe("provisioning directory mapping", () => {
  it("keeps valid provisioning jobs and maps operator job codes onto directory rows", () => {
    const jobs = parsePlatformProvisioningList(payload);
    expect(jobs).toHaveLength(2);
    expect(provisioningDirectoryRow(jobs[0]!)).toMatchObject({
      id: "JOB-000003",
      jobKey: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
      type: "First password change",
      tenant: "QA Clinic 1524",
      state: "Waiting",
      attempts: "1 / 3",
      canRetry: "yes",
    });
    expect(provisioningDirectoryRow(jobs[1]!)).toMatchObject({
      id: "JOB-000001",
      jobKey: "JOB-000001",
      type: "Register company",
      state: "Completed",
      error: "—",
      canRetry: "no",
    });
  });

  it("filters live provisioning rows by search, status, type, and company", () => {
    const rows = parsePlatformProvisioningList(payload).map(provisioningDirectoryRow);
    const schema = filterSchemas.provisioning!;
    expect(rows[0]).toMatchObject({ queuedDate: "2026-12-14", attemptsCount: "1" });
    expect(filterRows(rows, schema, "JOB-000003", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "password", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "", { state: "Waiting" }, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "", { type: "Register company" }, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "", { tenant: "QA Clinic 1524" }, [])).toHaveLength(2);
    expect(filterRows(rows, schema, "", { state: "Waiting", type: "First password change" }, [])).toHaveLength(1);
    expect(
      filterRows(
        rows,
        schema,
        "",
        {},
        [
          {
            id: "queued-day",
            join: "and",
            conditions: [{ id: "q1", field: "queuedDate", operator: "equals", value: "2026-12-14" }],
          },
        ],
      ),
    ).toHaveLength(2);
    expect(filterRows(rows, schema, "missing-job", {}, [])).toHaveLength(0);
  });
});
