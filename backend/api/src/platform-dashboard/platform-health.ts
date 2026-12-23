import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlatformServiceStatus, PlatformTenantRecord, ServiceState } from "./dashboard-report.js";

export type HealthSeverity = "healthy" | "warning" | "severe";
export type HealthStatusLabel = "Healthy" | "Degraded" | "Down";

type ProbeError = { code?: string; message?: string } | null;

type HttpProbe = {
  status: number;
  body: unknown;
  latencyMs: number;
  timedOut: boolean;
  unreachable: boolean;
};

export type HealthCollectorDeps = {
  token: string;
  admin: SupabaseClient;
  listTenants: () => Promise<PlatformTenantRecord[]>;
  apiBase: string;
  adminOrigin: string;
};

const probeTimeoutMs = 6000;

export function severityFromState(state: ServiceState): HealthSeverity {
  switch (state) {
    case "connected":
      return "healthy";
    case "not_connected":
      return "warning";
    case "down":
      return "severe";
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export function healthLabel(severity: HealthSeverity): HealthStatusLabel {
  switch (severity) {
    case "healthy":
      return "Healthy";
    case "warning":
      return "Degraded";
    case "severe":
      return "Down";
    default: {
      const exhaustive: never = severity;
      return exhaustive;
    }
  }
}

export function healthState(severity: HealthSeverity): ServiceState {
  switch (severity) {
    case "healthy":
      return "connected";
    case "warning":
      return "not_connected";
    case "severe":
      return "down";
    default: {
      const exhaustive: never = severity;
      return exhaustive;
    }
  }
}

export function isMissingDatabaseObject(error: ProbeError) {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  return (
    code === "PGRST202" ||
    code === "PGRST205" ||
    code === "42P01" ||
    code === "42883" ||
    /could not find the (table|function)|does not exist|schema cache/i.test(message)
  );
}

export function makeHealthCheck(input: {
  id: string;
  name: string;
  endpoint: string;
  severity: HealthSeverity;
  latencyMs: number | null;
  checkedAt: string;
  issue: string;
  detail: string;
}): PlatformServiceStatus {
  return {
    id: input.id,
    name: input.name,
    endpoint: input.endpoint,
    state: healthState(input.severity),
    severity: input.severity,
    status: healthLabel(input.severity),
    latencyMs: input.latencyMs,
    checkedAt: input.checkedAt,
    issue: input.severity === "healthy" ? "None" : input.issue,
    detail: input.detail,
  };
}

export function sortHealthChecks(services: PlatformServiceStatus[]) {
  const rank = (service: PlatformServiceStatus) => {
    const severity = service.severity ?? severityFromState(service.state);
    if (severity === "severe") return 0;
    if (severity === "warning") return 1;
    return 2;
  };
  return [...services].sort((left, right) => rank(left) - rank(right) || left.name.localeCompare(right.name));
}

export async function collectPlatformHealth(deps: HealthCollectorDeps): Promise<{
  records: PlatformTenantRecord[];
  services: PlatformServiceStatus[];
}> {
  const checkedAt = new Date().toISOString();
  const tenantsPromise = timed(deps.listTenants);
  const apiBase = deps.apiBase.replace(/\/$/, "");
  const adminOrigin = deps.adminOrigin.replace(/\/$/, "");
  const bearer = { Authorization: `Bearer ${deps.token}` };

  const [
    database,
    authStore,
    storage,
    plans,
    provisioning,
    identities,
    invoices,
    payments,
    usage,
    usageEvents,
    usageJobs,
    invoiceTemplate,
    email,
    billing,
    apiProcess,
    adminConsole,
    sessionApi,
    dashboardApi,
    tenantsApi,
    subscriptionsApi,
    plansApi,
    provisioningApi,
    identitiesApi,
    ticketsApi,
    announcementsApi,
    administratorsApi,
    auditDirectoryApi,
    templateApi,
    tenantAuthApi,
    tenantEntitlementsApi,
    tenantUsageApi,
    supportApi,
    auditApi,
    entitlementsApi,
  ] = await Promise.all([
    probeDatabase(tenantsPromise, checkedAt),
    probeAuthStore(deps.admin, checkedAt),
    probeStorage(deps.admin, checkedAt),
    probePlans(deps.admin, checkedAt),
    probeProvisioning(deps.admin, checkedAt),
    probeIdentities(deps.admin, checkedAt),
    probeInvoices(deps.admin, tenantsPromise, checkedAt),
    probePayments(deps.admin, checkedAt),
    probeUsage(deps.admin, checkedAt),
    probeUsageEvents(deps.admin, tenantsPromise, checkedAt),
    probeUsageJobs(deps.admin, checkedAt),
    probeInvoiceTemplate(deps.admin, checkedAt),
    probeEmail(checkedAt),
    probeBilling(checkedAt),
    probeHttpJson({
      id: "api-process",
      name: "Node.js API",
      endpoint: "GET /health",
      url: `${apiBase}/health`,
      checkedAt,
      expect: (probe) =>
        probe.status === 200 && isRecord(probe.body) && probe.body.status === "ok"
          ? { severity: "healthy", detail: "The API process is responding." }
          : { severity: "severe", issue: httpIssue(probe, "The API process did not return a healthy /health response.") },
    }),
    probeHttpJson({
      id: "admin-console",
      name: "Super Admin console",
      endpoint: `GET ${adminOrigin}/login`,
      url: `${adminOrigin}/login`,
      checkedAt,
      expect: (probe) =>
        probe.status >= 200 && probe.status < 400
          ? { severity: "healthy", detail: "The Super Admin console login page is reachable." }
          : {
              severity: "warning",
              issue: httpIssue(probe, "The Super Admin console did not return a usable login page."),
            },
    }),
    probeHttpJson({
      id: "super-admin-session",
      name: "Super Admin session API",
      endpoint: "GET /api/v1/platform/auth/me",
      url: `${apiBase}/api/v1/platform/auth/me`,
      headers: bearer,
      checkedAt,
      expect: (probe) =>
        probe.status === 200 && isRecord(probe.body)
          ? { severity: "healthy", detail: "The Super Admin session API accepted the current operator." }
          : { severity: "severe", issue: httpIssue(probe, "The Super Admin session API rejected the current operator token.") },
    }),
    probeHttpJson({
      id: "dashboard-api",
      name: "Dashboard API",
      endpoint: "GET /api/v1/platform/dashboard",
      url: `${apiBase}/api/v1/platform/dashboard`,
      headers: bearer,
      checkedAt,
      expect: (probe) =>
        probe.status === 200 && isRecord(probe.body) && isRecord(probe.body.metrics)
          ? { severity: "healthy", detail: "The dashboard API returned live company metrics." }
          : { severity: "severe", issue: httpIssue(probe, "The dashboard API did not return live company metrics.") },
    }),
    probeHttpJson({
      id: "companies-api",
      name: "Companies API",
      endpoint: "GET /api/v1/platform/tenants",
      url: `${apiBase}/api/v1/platform/tenants`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const tenants = isRecord(probe.body) && Array.isArray(probe.body.tenants) ? probe.body.tenants : null;
        return probe.status === 200 && tenants
          ? {
              severity: "healthy",
              detail: `${tenants.length} ${tenants.length === 1 ? "company record was" : "company records were"} returned.`,
            }
          : { severity: "severe", issue: httpIssue(probe, "The companies API did not return a tenant list.") };
      },
    }),
    probeHttpJson({
      id: "subscriptions-api",
      name: "Subscriptions API",
      endpoint: "GET /api/v1/platform/subscriptions",
      url: `${apiBase}/api/v1/platform/subscriptions`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const subscriptions =
          isRecord(probe.body) && Array.isArray(probe.body.subscriptions) ? probe.body.subscriptions : null;
        return probe.status === 200 && subscriptions
          ? {
              severity: "healthy",
              detail: `${subscriptions.length} ${subscriptions.length === 1 ? "subscription was" : "subscriptions were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The subscriptions API did not return live subscription records."),
            };
      },
    }),
    probeHttpJson({
      id: "plans-api",
      name: "Plans API",
      endpoint: "GET /api/v1/platform/plans",
      url: `${apiBase}/api/v1/platform/plans`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const plansBody = isRecord(probe.body) && Array.isArray(probe.body.plans) ? probe.body.plans : null;
        return probe.status === 200 && plansBody
          ? {
              severity: "healthy",
              detail: `${plansBody.length} ${plansBody.length === 1 ? "plan was" : "plans were"} returned.`,
            }
          : { severity: "severe", issue: httpIssue(probe, "The plans API did not return the commercial catalog.") };
      },
    }),
    probeHttpJson({
      id: "provisioning-api",
      name: "Provisioning API",
      endpoint: "GET /api/v1/platform/provisioning",
      url: `${apiBase}/api/v1/platform/provisioning`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const jobs = isRecord(probe.body) && Array.isArray(probe.body.jobs) ? probe.body.jobs : null;
        return probe.status === 200 && jobs
          ? {
              severity: "healthy",
              detail: `${jobs.length} ${jobs.length === 1 ? "provisioning job was" : "provisioning jobs were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The provisioning API did not return company setup jobs."),
            };
      },
    }),
    probeHttpJson({
      id: "identities-api",
      name: "Identities API",
      endpoint: "GET /api/v1/platform/identities",
      url: `${apiBase}/api/v1/platform/identities`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const identitiesBody =
          isRecord(probe.body) && Array.isArray(probe.body.identities) ? probe.body.identities : null;
        return probe.status === 200 && identitiesBody
          ? {
              severity: "healthy",
              detail: `${identitiesBody.length} ${identitiesBody.length === 1 ? "identity was" : "identities were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The identities API did not return tenant administrator logins."),
            };
      },
    }),
    probeHttpJson({
      id: "tickets-api",
      name: "Support tickets API",
      endpoint: "GET /api/v1/platform/tickets",
      url: `${apiBase}/api/v1/platform/tickets`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const tickets = isRecord(probe.body) && Array.isArray(probe.body.tickets) ? probe.body.tickets : null;
        return probe.status === 200 && tickets
          ? {
              severity: "healthy",
              detail: `${tickets.length} ${tickets.length === 1 ? "support ticket was" : "support tickets were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The support tickets API did not return the ticket queue."),
            };
      },
    }),
    probeHttpJson({
      id: "announcements-api",
      name: "Announcements API",
      endpoint: "GET /api/v1/platform/announcements",
      url: `${apiBase}/api/v1/platform/announcements`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const announcements =
          isRecord(probe.body) && Array.isArray(probe.body.announcements) ? probe.body.announcements : null;
        return probe.status === 200 && announcements
          ? {
              severity: "healthy",
              detail: `${announcements.length} ${announcements.length === 1 ? "announcement was" : "announcements were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The announcements API did not return the notice list."),
            };
      },
    }),
    probeHttpJson({
      id: "administrators-api",
      name: "Administrators API",
      endpoint: "GET /api/v1/platform/administrators",
      url: `${apiBase}/api/v1/platform/administrators`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const administrators =
          isRecord(probe.body) && Array.isArray(probe.body.administrators) ? probe.body.administrators : null;
        return probe.status === 200 && administrators
          ? {
              severity: "healthy",
              detail: `${administrators.length} ${administrators.length === 1 ? "platform administrator was" : "platform administrators were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The administrators API did not return the operator directory."),
            };
      },
    }),
    probeHttpJson({
      id: "audit-directory-api",
      name: "Audit logs API",
      endpoint: "GET /api/v1/platform/audit",
      url: `${apiBase}/api/v1/platform/audit`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const events = isRecord(probe.body) && Array.isArray(probe.body.events) ? probe.body.events : null;
        return probe.status === 200 && events
          ? {
              severity: "healthy",
              detail: `${events.length} ${events.length === 1 ? "audit event was" : "audit events were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The audit logs API did not return the platform event history."),
            };
      },
    }),
    probeHttpJson({
      id: "invoice-template-api",
      name: "Invoice template API",
      endpoint: "GET /api/v1/platform/invoice-template",
      url: `${apiBase}/api/v1/platform/invoice-template`,
      headers: bearer,
      checkedAt,
      expect: (probe) =>
        probe.status === 200 && isRecord(probe.body) && isRecord(probe.body.template)
          ? { severity: "healthy", detail: "The invoice template API returned the saved layout." }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The invoice template API did not return the saved layout."),
            },
    }),
    probeHttpJson({
      id: "setting-sections-api",
      name: "Platform settings API",
      endpoint: "GET /api/v1/platform/setting-sections",
      url: `${apiBase}/api/v1/platform/setting-sections`,
      headers: bearer,
      checkedAt,
      expect: (probe) => {
        const settings = isRecord(probe.body) && Array.isArray(probe.body.sections) ? probe.body.sections : null;
        return probe.status === 200 && settings
          ? {
              severity: "healthy",
              detail: `${settings.length} ${settings.length === 1 ? "settings section was" : "settings sections were"} returned.`,
            }
          : {
              severity: "severe",
              issue: httpIssue(probe, "The platform settings API did not return the settings sections."),
            };
      },
    }),
    probeHttpJson({
      id: "tenant-auth-api",
      name: "Tenant session API",
      endpoint: "GET /api/v1/tenant/auth/me",
      url: `${apiBase}/api/v1/tenant/auth/me`,
      checkedAt,
      expect: (probe) =>
        probe.status === 401
          ? { severity: "healthy", detail: "The tenant session API is reachable and requires a tenant sign-in." }
          : {
              severity: probe.status >= 500 || probe.unreachable || probe.timedOut ? "severe" : "warning",
              issue: httpIssue(probe, "The tenant session API did not reject an unsigned request as expected."),
            },
    }),
    probeHttpJson({
      id: "tenant-entitlements-route",
      name: "Tenant entitlements API",
      endpoint: "GET /api/v1/tenant/entitlements",
      url: `${apiBase}/api/v1/tenant/entitlements`,
      checkedAt,
      expect: (probe) =>
        probe.status === 401
          ? {
              severity: "healthy",
              detail: "The tenant entitlements API is reachable and requires a tenant sign-in.",
            }
          : {
              severity: probe.status >= 500 || probe.unreachable || probe.timedOut ? "severe" : "warning",
              issue: httpIssue(probe, "The tenant entitlements API did not reject an unsigned request as expected."),
            },
    }),
    probeHttpJson({
      id: "tenant-usage-route",
      name: "Tenant usage API",
      endpoint: "GET /api/v1/tenant/usage",
      url: `${apiBase}/api/v1/tenant/usage`,
      checkedAt,
      expect: (probe) =>
        probe.status === 401
          ? { severity: "healthy", detail: "The tenant usage API is reachable and requires a tenant sign-in." }
          : {
              severity: probe.status >= 500 || probe.unreachable || probe.timedOut ? "severe" : "warning",
              issue: httpIssue(probe, "The tenant usage API did not reject an unsigned request as expected."),
            },
    }),
    probeTenantScopedApi({
      id: "company-support-api",
      name: "Company support API",
      path: (tenantId) => `/api/v1/platform/tenants/${tenantId}/support`,
      expectedKey: "tickets",
      tenantsPromise,
      apiBase,
      headers: bearer,
      checkedAt,
    }),
    probeTenantScopedApi({
      id: "company-audit-api",
      name: "Company audit API",
      path: (tenantId) => `/api/v1/platform/tenants/${tenantId}/audit?page=1&pageSize=1`,
      expectedKey: "events",
      tenantsPromise,
      apiBase,
      headers: bearer,
      checkedAt,
    }),
    probeTenantScopedApi({
      id: "company-entitlements-api",
      name: "Company entitlements API",
      path: (tenantId) => `/api/v1/platform/tenants/${tenantId}/entitlements`,
      expectedKey: "moduleIds",
      tenantsPromise,
      apiBase,
      headers: bearer,
      checkedAt,
    }),
  ]);

  const records = tenantsPromiseResult(await tenantsPromise);
  return {
    records,
    services: sortHealthChecks([
      database,
      authStore,
      storage,
      plans,
      provisioning,
      identities,
      invoices,
      payments,
      usage,
      usageEvents,
      usageJobs,
      invoiceTemplate,
      email,
      billing,
      apiProcess,
      adminConsole,
      sessionApi,
      dashboardApi,
      tenantsApi,
      subscriptionsApi,
      plansApi,
      provisioningApi,
      identitiesApi,
      ticketsApi,
      announcementsApi,
      administratorsApi,
      auditDirectoryApi,
      templateApi,
      tenantAuthApi,
      tenantEntitlementsApi,
      tenantUsageApi,
      supportApi,
      auditApi,
      entitlementsApi,
    ]),
  };
}

async function probeDatabase(
  tenantsPromise: Promise<{ ok: true; value: PlatformTenantRecord[]; latencyMs: number } | { ok: false; latencyMs: number }>,
  checkedAt: string,
) {
  const result = await tenantsPromise;
  if (!result.ok) {
    return makeHealthCheck({
      id: "postgresql",
      name: "PostgreSQL",
      endpoint: "RPC platform_list_tenants",
      severity: "severe",
      latencyMs: result.latencyMs,
      checkedAt,
      issue: "The database query for company records failed. Super Admin tenant data cannot be read.",
      detail: "The database query failed.",
    });
  }
  return makeHealthCheck({
    id: "postgresql",
    name: "PostgreSQL",
    endpoint: "RPC platform_list_tenants",
    severity: "healthy",
    latencyMs: result.latencyMs,
    checkedAt,
    issue: "None",
    detail: `${result.value.length} tenant ${result.value.length === 1 ? "record is" : "records are"} available.`,
  });
}

async function probeAuthStore(admin: SupabaseClient, checkedAt: string) {
  const started = Date.now();
  try {
    const { error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
    const latencyMs = Date.now() - started;
    if (error) {
      return makeHealthCheck({
        id: "supabase-auth",
        name: "Supabase Auth",
        endpoint: "Auth Admin listUsers",
        severity: "severe",
        latencyMs,
        checkedAt,
        issue: "Supabase Auth could not list administrator accounts. Sign-in and identity checks will fail.",
        detail: "Auth Admin lookup failed.",
      });
    }
    return makeHealthCheck({
      id: "supabase-auth",
      name: "Supabase Auth",
      endpoint: "Auth Admin listUsers",
      severity: "healthy",
      latencyMs,
      checkedAt,
      issue: "None",
      detail: "Auth Admin accepted a directory lookup.",
    });
  } catch {
    return makeHealthCheck({
      id: "supabase-auth",
      name: "Supabase Auth",
      endpoint: "Auth Admin listUsers",
      severity: "severe",
      latencyMs: Date.now() - started,
      checkedAt,
      issue: "Supabase Auth could not be reached. Sign-in and identity checks will fail.",
      detail: "Auth Admin lookup failed.",
    });
  }
}

async function probeStorage(admin: SupabaseClient, checkedAt: string) {
  const started = Date.now();
  try {
    const { data, error } = await admin.storage.listBuckets();
    const latencyMs = Date.now() - started;
    if (error) {
      return makeHealthCheck({
        id: "object-storage",
        name: "Object storage",
        endpoint: "Storage listBuckets",
        severity: "severe",
        latencyMs,
        checkedAt,
        issue: "Object storage could not list buckets. File and logo storage checks cannot complete.",
        detail: "Storage could not be reached.",
      });
    }
    const count = data?.length ?? 0;
    return makeHealthCheck({
      id: "object-storage",
      name: "Object storage",
      endpoint: "Storage listBuckets",
      severity: "healthy",
      latencyMs,
      checkedAt,
      issue: "None",
      detail: `${count} storage ${count === 1 ? "bucket is" : "buckets are"} available.`,
    });
  } catch {
    return makeHealthCheck({
      id: "object-storage",
      name: "Object storage",
      endpoint: "Storage listBuckets",
      severity: "severe",
      latencyMs: Date.now() - started,
      checkedAt,
      issue: "Object storage is not configured or could not be reached.",
      detail: "Object storage is not configured.",
    });
  }
}

async function probePlans(admin: SupabaseClient, checkedAt: string) {
  return probeRpc({
    admin,
    id: "plans-rpc",
    name: "Plans catalog",
    endpoint: "RPC platform_list_plans",
    rpc: "platform_list_plans",
    checkedAt,
    healthy: (data) => {
      const count = Array.isArray(data) ? data.length : Array.isArray(parseJson(data)) ? (parseJson(data) as unknown[]).length : null;
      return count === null
        ? { severity: "severe", issue: "The plans catalog returned an unreadable payload." }
        : { severity: "healthy", detail: `${count} ${count === 1 ? "plan is" : "plans are"} stored.` };
    },
    failed: "The plans catalog query failed. Plan and subscription screens cannot load commercial terms.",
    missing: "The plans catalog function is missing. Apply the hosted plan migrations before using plan screens.",
  });
}

async function probeProvisioning(admin: SupabaseClient, checkedAt: string) {
  return probeRpc({
    admin,
    id: "provisioning-rpc",
    name: "Provisioning jobs",
    endpoint: "RPC platform_list_provisioning_jobs",
    rpc: "platform_list_provisioning_jobs",
    checkedAt,
    healthy: (data) => {
      const payload = typeof data === "string" ? parseJson(data) : data;
      const count = Array.isArray(payload) ? payload.length : null;
      return count === null
        ? { severity: "warning", issue: "Provisioning jobs returned an unreadable payload. The API can still fall back to tenant rows." }
        : { severity: "healthy", detail: `${count} ${count === 1 ? "provisioning job is" : "provisioning jobs are"} stored.` };
    },
    failed: "Provisioning job storage could not be read. Onboarding screens may show fallback company rows only.",
    missing: "Provisioning job storage is unavailable. Onboarding screens fall back to company rows until migration 0010 is readable.",
    missingSeverity: "warning",
    failedSeverity: "warning",
  });
}

async function probeIdentities(admin: SupabaseClient, checkedAt: string) {
  return probeRpc({
    admin,
    id: "identities-rpc",
    name: "Identity directory",
    endpoint: "RPC platform_list_identities",
    rpc: "platform_list_identities",
    checkedAt,
    healthy: (data) => {
      const payload = typeof data === "string" ? parseJson(data) : data;
      const count = Array.isArray(payload) ? payload.length : null;
      return count === null
        ? { severity: "warning", issue: "Identity directory returned an unreadable payload. The API can still use the tenant-admin fallback." }
        : { severity: "healthy", detail: `${count} ${count === 1 ? "identity is" : "identities are"} stored.` };
    },
    failed: "Identity directory storage could not be read. The API will fall back to tenant administrator rows.",
    missing: "Identity directory function is unavailable. The API is using the tenant-admin fallback.",
    missingSeverity: "warning",
    failedSeverity: "warning",
  });
}

async function probeInvoices(
  admin: SupabaseClient,
  tenantsPromise: Promise<{ ok: true; value: PlatformTenantRecord[]; latencyMs: number } | { ok: false; latencyMs: number }>,
  checkedAt: string,
) {
  const started = Date.now();
  const tenants = await tenantsPromise;
  const template = await admin.rpc("platform_get_invoice_template");
  const latencyMs = Date.now() - started;
  if (!tenants.ok) {
    return makeHealthCheck({
      id: "invoices-api",
      name: "Invoices API",
      endpoint: "GET /api/v1/platform/invoices",
      severity: "severe",
      latencyMs,
      checkedAt,
      issue: "Invoice health could not rebuild billing rows because company records were unavailable.",
      detail: "Invoice source data failed.",
    });
  }
  if (template.error) {
    return makeHealthCheck({
      id: "invoices-api",
      name: "Invoices API",
      endpoint: "GET /api/v1/platform/invoices",
      severity: "severe",
      latencyMs,
      checkedAt,
      issue: "Invoice template storage could not be read, so GET /api/v1/platform/invoices cannot confirm the current invoice layout.",
      detail: "Invoice template query failed.",
    });
  }
  return makeHealthCheck({
    id: "invoices-api",
    name: "Invoices API",
    endpoint: "GET /api/v1/platform/invoices",
    severity: "healthy",
    latencyMs,
    checkedAt,
    issue: "None",
    detail: `${tenants.value.length} current ${tenants.value.length === 1 ? "invoice can" : "invoices can"} be built from company records. Health checks do not rewrite invoice rows.`,
  });
}

async function probePayments(admin: SupabaseClient, checkedAt: string) {
  return probeRpc({
    admin,
    id: "payments-api",
    name: "Payments API",
    endpoint: "GET /api/v1/platform/payments",
    rpc: "platform_list_subscription_payments",
    checkedAt,
    healthy: (data) => {
      const payload = typeof data === "string" ? parseJson(data) : data;
      const count = Array.isArray(payload) ? payload.length : null;
      return count === null
        ? { severity: "severe", issue: "Stored payments returned an unreadable payload. GET /api/v1/platform/payments cannot confirm settlements." }
        : {
            severity: "healthy",
            detail: `${count} stored ${count === 1 ? "payment is" : "payments are"} available. Health checks do not rewrite payment rows.`,
          };
    },
    failed: "Stored platform payments could not be read. GET /api/v1/platform/payments cannot confirm settlement history.",
    missing: "Payment persistence is unavailable. Apply migration 0015 before relying on stored settlement rows.",
  });
}

async function probeUsage(admin: SupabaseClient, checkedAt: string) {
  return probeRpc({
    admin,
    id: "usage-api",
    name: "Usage API",
    endpoint: "GET /api/v1/platform/usage",
    rpc: "platform_list_tenant_usage",
    checkedAt,
    healthy: (data) => {
      const payload = typeof data === "string" ? parseJson(data) : data;
      const countValue = Array.isArray(payload) ? payload.length : null;
      return countValue === null
        ? { severity: "severe", issue: "Usage RPC returned an unreadable payload." }
        : {
            severity: "healthy",
            detail: `${countValue} usage ${countValue === 1 ? "row was" : "rows were"} returned by the usage RPC.`,
          };
    },
    failed: "Usage meters could not be read. GET /api/v1/platform/usage cannot return tenant totals.",
    missing: "Usage metering is unavailable because migration 0007 is not readable.",
  });
}

async function probeUsageEvents(
  admin: SupabaseClient,
  tenantsPromise: Promise<{ ok: true; value: PlatformTenantRecord[]; latencyMs: number } | { ok: false; latencyMs: number }>,
  checkedAt: string,
) {
  const tenants = await tenantsPromise;
  if (!tenants.ok || tenants.value.length === 0) {
    return makeHealthCheck({
      id: "usage-events",
      name: "Usage event ledger",
      endpoint: "RPC platform_list_tenant_usage_events",
      severity: "warning",
      latencyMs: tenants.ok ? tenants.latencyMs : tenants.latencyMs,
      checkedAt,
      issue: tenants.ok
        ? "No company exists yet, so the usage event ledger was not queried."
        : "Company records were unavailable, so the usage event ledger could not be checked.",
      detail: "Usage event ledger was not queried.",
    });
  }
  const started = Date.now();
  const { data, error } = await admin.rpc("platform_list_tenant_usage_events", { tenant_id: tenants.value[0]!.id });
  const latencyMs = Date.now() - started;
  if (error) {
    return makeHealthCheck({
      id: "usage-events",
      name: "Usage event ledger",
      endpoint: "RPC platform_list_tenant_usage_events",
      severity: "warning",
      latencyMs,
      checkedAt,
      issue: isMissingDatabaseObject(error)
        ? "Usage event ledger is unavailable because migration 0016 is not applied. Tracking events are synthesized from saved meters."
        : "Usage event ledger could not be read. Tracking history is falling back to saved meters.",
      detail: "Usage events are using the fallback ledger.",
    });
  }
  const payload = typeof data === "string" ? parseJson(data) : data;
  if (!Array.isArray(payload)) {
    return makeHealthCheck({
      id: "usage-events",
      name: "Usage event ledger",
      endpoint: "RPC platform_list_tenant_usage_events",
      severity: "warning",
      latencyMs,
      checkedAt,
      issue: "Usage event ledger returned an unreadable payload. Tracking history is falling back to saved meters.",
      detail: "Usage events payload was unreadable.",
    });
  }
  return makeHealthCheck({
    id: "usage-events",
    name: "Usage event ledger",
    endpoint: "RPC platform_list_tenant_usage_events",
    severity: "healthy",
    latencyMs,
    checkedAt,
    issue: "None",
    detail: `${payload.length} usage ${payload.length === 1 ? "event is" : "events are"} stored for the first company.`,
  });
}

async function probeUsageJobs(admin: SupabaseClient, checkedAt: string) {
  const started = Date.now();
  const { error } = await admin.rpc("platform_enqueue_usage_collect", { slot: "health-check" });
  const latencyMs = Date.now() - started;
  if (!error) {
    return makeHealthCheck({
      id: "usage-collection",
      name: "Usage collection jobs",
      endpoint: "RPC platform_enqueue_usage_collect",
      severity: "warning",
      latencyMs,
      checkedAt,
      issue: "The usage collection function accepted an invalid health-check slot. Job writes from health checks are not allowed.",
      detail: "Usage collection slot validation did not reject the probe.",
    });
  }
  if (error.code === "22023" || /invalid_slot/i.test(error.message ?? "")) {
    return makeHealthCheck({
      id: "usage-collection",
      name: "Usage collection jobs",
      endpoint: "RPC platform_enqueue_usage_collect",
      severity: "healthy",
      latencyMs,
      checkedAt,
      issue: "None",
      detail: "Usage collection functions are reachable. Health checks do not enqueue or claim jobs.",
    });
  }
  return makeHealthCheck({
    id: "usage-collection",
    name: "Usage collection jobs",
    endpoint: "RPC platform_enqueue_usage_collect",
    severity: "warning",
    latencyMs,
    checkedAt,
    issue: isMissingDatabaseObject(error)
      ? "Usage collection jobs are unavailable because migration 0017 is not applied. The worker cannot enqueue the 45-minute IST collection, and usage reads still remasure storage."
      : "Usage collection functions could not be reached. The 45-minute IST collector cannot be confirmed.",
    detail: "Usage collection jobs are unavailable.",
  });
}

async function probeInvoiceTemplate(admin: SupabaseClient, checkedAt: string) {
  return probeRpc({
    admin,
    id: "invoice-template-store",
    name: "Invoice template store",
    endpoint: "RPC platform_get_invoice_template",
    rpc: "platform_get_invoice_template",
    checkedAt,
    healthy: (data) => {
      const payload = typeof data === "string" ? parseJson(data) : data;
      return isRecord(payload)
        ? { severity: "healthy", detail: "The saved invoice template is readable." }
        : { severity: "warning", issue: "Invoice template storage returned an unreadable payload. The API is using the in-memory fallback." };
    },
    failed: "Invoice template storage could not be read. The API is using the in-memory fallback layout.",
    missing: "Invoice template storage is unavailable. The API is using the in-memory fallback layout.",
    missingSeverity: "warning",
    failedSeverity: "warning",
  });
}

async function probeEmail(checkedAt: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.INVOICE_FROM_EMAIL?.trim();
  if (!apiKey || !from) {
    return makeHealthCheck({
      id: "email-delivery",
      name: "Email delivery",
      endpoint: "Resend / invoice mail config",
      severity: "warning",
      latencyMs: null,
      checkedAt,
      issue: "Invoice email is not configured. Set RESEND_API_KEY and INVOICE_FROM_EMAIL before sending invoices.",
      detail: "No email provider is configured.",
    });
  }
  const probe = await probeRequest("https://api.resend.com/domains", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (probe.status === 200) {
    return makeHealthCheck({
      id: "email-delivery",
      name: "Email delivery",
      endpoint: "GET https://api.resend.com/domains",
      severity: "healthy",
      latencyMs: probe.latencyMs,
      checkedAt,
      issue: "None",
      detail: "Resend accepted the configured invoice-email credentials.",
    });
  }
  return makeHealthCheck({
    id: "email-delivery",
    name: "Email delivery",
    endpoint: "GET https://api.resend.com/domains",
    severity: probe.status === 401 || probe.status === 403 ? "severe" : "warning",
    latencyMs: probe.latencyMs,
    checkedAt,
    issue:
      probe.status === 401 || probe.status === 403
        ? "Resend rejected the configured credentials. Invoice send will fail until the API key is corrected."
        : httpIssue(probe, "Resend could not be reached to confirm invoice email delivery."),
    detail: "Email provider check failed.",
  });
}

async function probeBilling(checkedAt: string) {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) {
    return makeHealthCheck({
      id: "billing-provider",
      name: "Billing provider",
      endpoint: "Stripe account",
      severity: "warning",
      latencyMs: null,
      checkedAt,
      issue: "No billing provider is configured. Platform invoices are generated without a payment processor.",
      detail: "No billing provider is configured.",
    });
  }
  const probe = await probeRequest("https://api.stripe.com/v1/account", {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (probe.status === 200) {
    return makeHealthCheck({
      id: "billing-provider",
      name: "Billing provider",
      endpoint: "GET https://api.stripe.com/v1/account",
      severity: "healthy",
      latencyMs: probe.latencyMs,
      checkedAt,
      issue: "None",
      detail: "Stripe accepted the configured billing credentials.",
    });
  }
  return makeHealthCheck({
    id: "billing-provider",
    name: "Billing provider",
    endpoint: "GET https://api.stripe.com/v1/account",
    severity: probe.status === 401 ? "severe" : "warning",
    latencyMs: probe.latencyMs,
    checkedAt,
    issue:
      probe.status === 401
        ? "Stripe rejected the configured secret. Payment-processor checks will fail until the key is corrected."
        : httpIssue(probe, "Stripe could not be reached to confirm the billing provider."),
    detail: "Billing provider check failed.",
  });
}

async function probeRpc(input: {
  admin: SupabaseClient;
  id: string;
  name: string;
  endpoint: string;
  rpc: string;
  checkedAt: string;
  healthy: (data: unknown) => { severity: HealthSeverity; detail?: string; issue?: string };
  failed: string;
  missing: string;
  missingSeverity?: HealthSeverity;
  failedSeverity?: HealthSeverity;
}) {
  const started = Date.now();
  const { data, error } = await input.admin.rpc(input.rpc);
  const latencyMs = Date.now() - started;
  if (error) {
    const missing = isMissingDatabaseObject(error);
    return makeHealthCheck({
      id: input.id,
      name: input.name,
      endpoint: input.endpoint,
      severity: missing ? (input.missingSeverity ?? "severe") : (input.failedSeverity ?? "severe"),
      latencyMs,
      checkedAt: input.checkedAt,
      issue: missing ? input.missing : input.failed,
      detail: missing ? input.missing : input.failed,
    });
  }
  const outcome = input.healthy(data);
  return makeHealthCheck({
    id: input.id,
    name: input.name,
    endpoint: input.endpoint,
    severity: outcome.severity,
    latencyMs,
    checkedAt: input.checkedAt,
    issue: outcome.issue ?? "None",
    detail: outcome.detail ?? outcome.issue ?? input.name,
  });
}

async function probeTenantScopedApi(input: {
  id: string;
  name: string;
  path: (tenantId: string) => string;
  expectedKey: string;
  tenantsPromise: Promise<{ ok: true; value: PlatformTenantRecord[]; latencyMs: number } | { ok: false; latencyMs: number }>;
  apiBase: string;
  headers: Record<string, string>;
  checkedAt: string;
}) {
  const tenants = await input.tenantsPromise;
  if (!tenants.ok || tenants.value.length === 0) {
    return makeHealthCheck({
      id: input.id,
      name: input.name,
      endpoint: `GET ${input.path(":id")}`,
      severity: "warning",
      latencyMs: tenants.latencyMs,
      checkedAt: input.checkedAt,
      issue: tenants.ok
        ? "No company exists yet, so this tenant API was not called."
        : "Company records were unavailable, so this tenant API could not be called.",
      detail: "Tenant API was not called.",
    });
  }
  const tenantId = tenants.value[0]!.id;
  return probeHttpJson({
    id: input.id,
    name: input.name,
    endpoint: `GET ${input.path(tenantId).replace(tenantId, ":id")}`,
    url: `${input.apiBase}${input.path(tenantId)}`,
    headers: input.headers,
    checkedAt: input.checkedAt,
    expect: (probe) =>
      probe.status === 200 && isRecord(probe.body) && input.expectedKey in probe.body
        ? { severity: "healthy", detail: `${input.name} returned live data for one company.` }
        : { severity: "severe", issue: httpIssue(probe, `${input.name} did not return live company data.`) },
  });
}

async function probeHttpJson(input: {
  id: string;
  name: string;
  endpoint: string;
  url: string;
  headers?: Record<string, string>;
  checkedAt: string;
  expect: (probe: HttpProbe) => { severity: HealthSeverity; detail?: string; issue?: string };
}) {
  const probe = await probeRequest(input.url, input.headers ? { headers: input.headers } : {});
  const outcome = input.expect(probe);
  return makeHealthCheck({
    id: input.id,
    name: input.name,
    endpoint: input.endpoint,
    severity: outcome.severity,
    latencyMs: probe.latencyMs,
    checkedAt: input.checkedAt,
    issue: outcome.issue ?? "None",
    detail: outcome.detail ?? outcome.issue ?? input.name,
  });
}

async function probeRequest(url: string, init: { headers?: Record<string, string> } = {}): Promise<HttpProbe> {
  const started = Date.now();
  try {
    const response = await fetch(url, {
      ...(init.headers ? { headers: init.headers } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(probeTimeoutMs),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: parseJson(text),
      latencyMs: Date.now() - started,
      timedOut: false,
      unreachable: false,
    };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      status: 0,
      body: null,
      latencyMs: Date.now() - started,
      timedOut,
      unreachable: !timedOut,
    };
  }
}

async function timed<T>(run: () => Promise<T>) {
  const started = Date.now();
  try {
    return { ok: true as const, value: await run(), latencyMs: Date.now() - started };
  } catch {
    return { ok: false as const, latencyMs: Date.now() - started };
  }
}

function tenantsPromiseResult(
  result: { ok: true; value: PlatformTenantRecord[]; latencyMs: number } | { ok: false; latencyMs: number },
) {
  return result.ok ? result.value : [];
}

function httpIssue(probe: HttpProbe, fallback: string) {
  if (probe.timedOut) return `${fallback} The request timed out after 6 seconds.`;
  if (probe.unreachable) return `${fallback} The request could not connect.`;
  if (probe.status === 401) return `${fallback} The API returned 401 unauthorized.`;
  if (probe.status === 403) return `${fallback} The API returned 403 forbidden.`;
  if (probe.status === 404) return `${fallback} The API returned 404 not found.`;
  if (probe.status >= 500) return `${fallback} The API returned ${probe.status}.`;
  if (probe.status > 0) return `${fallback} The API returned ${probe.status}.`;
  return fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseJson(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
