import type { PlatformRow } from "./data";

export type FilterKind = "text" | "identifier" | "select" | "date" | "number";
export type FilterOperator =
  | "contains"
  | "does_not_contain"
  | "starts_with"
  | "ends_with"
  | "equals"
  | "not_equals"
  | "in"
  | "not_in"
  | "any_of"
  | "none_of"
  | "before"
  | "after"
  | "on"
  | "greater_than"
  | "at_least"
  | "less_than"
  | "at_most"
  | "between"
  | "today"
  | "yesterday"
  | "last_n_days"
  | "next_n_days"
  | "this_month"
  | "last_month"
  | "is_empty"
  | "not_empty";

export type FilterField = {
  key: string;
  label: string;
  kind: FilterKind;
  multiValue?: boolean;
  safeInUrl?: boolean;
  unit?: string;
  financial?: boolean;
  dependsOn?: string;
  defaultValue?: string;
  apiField?: string;
  permission?: string;
  source?:
    "direct" | "related" | "derived" | "aggregate" | "external" | "mock-only" | "unsupported";
  backendCapability?: "mock-only" | "future-api" | "integration-dependent" | "unavailable";
};

export type FilterCondition = {
  id: string;
  field: string;
  operator: FilterOperator;
  value: string;
  valueTo?: string;
};

export type FilterGroup = {
  id: string;
  join: "and" | "or";
  conditions: FilterCondition[];
  groups?: FilterGroup[];
};

export type FilterSchema = {
  fields: FilterField[];
  quickFields: string[];
  searchFields: string[];
  queryInUrl?: boolean;
  searchPlaceholder?: string;
};

export type FilterPreset = {
  id: string;
  label: string;
  quick?: Record<string, string>;
  conditions?: Omit<FilterCondition, "id">[];
};

export const filterPresets: Record<string, FilterPreset[]> = {
  companies: [
    {
      id: "active-business",
      label: "Active companies on Business",
      quick: { status: "Active", plan: "Business" },
    },
  ],
  provisioning: [
    { id: "waiting-jobs", label: "Waiting provisioning jobs", quick: { state: "Waiting" } },
    { id: "failed-jobs", label: "Failed provisioning jobs", quick: { state: "Failed" } },
    { id: "completed-jobs", label: "Completed provisioning jobs", quick: { state: "Completed" } },
  ],
  subscriptions: [
    {
      id: "renewals-30-days",
      label: "Renewals due in 30 days",
      conditions: [{ field: "renewal", operator: "next_n_days", value: "30" }],
    },
  ],
  billing: [
    {
      id: "overdue-invoices",
      label: "Overdue subscription invoices",
      quick: { status: "Overdue" },
    },
  ],
  usage: [
    { id: "exceeded-quotas", label: "Exceeded usage limits", quick: { alert: "Exceeded email" } },
    { id: "exceeded-storage", label: "Exceeded storage", quick: { alert: "Exceeded storage" } },
    { id: "near-storage", label: "Near storage limit", quick: { alert: "Near storage limit" } },
    { id: "near-multiple", label: "Near several limits", quick: { alert: "Near multiple limits" } },
    { id: "within-limit", label: "Within limit", quick: { alert: "Within limit" } },
  ],
  backups: [
    { id: "recovery-scopes", label: "Live recovery scopes", quick: { kind: "Recovery scope" } },
    { id: "backup-jobs", label: "Backup jobs", quick: { kind: "Backup job" } },
    { id: "failed-backups", label: "Failed or mismatched jobs", quick: { status: "Failed" } },
    { id: "ready-recovery", label: "Recovery ready", quick: { recovery: "Ready" } },
  ],
  tickets: [
    {
      id: "unassigned-tickets",
      label: "Unassigned support tickets",
      quick: { assignee: "Unassigned" },
    },
  ],
  audit: [
    {
      id: "recent-admin-changes",
      label: "Recent administrative changes",
      conditions: [{ field: "timestamp", operator: "last_n_days", value: "7" }],
    },
  ],
};

export function groupsForPreset(preset: FilterPreset): FilterGroup[] {
  if (!preset.conditions?.length) return [];
  return [
    {
      id: `preset-${preset.id}`,
      join: "and",
      conditions: preset.conditions.map((condition, index) => ({
        ...condition,
        id: `preset-${preset.id}-${index + 1}`,
      })),
    },
  ];
}

const f = (
  key: string,
  label: string,
  kind: FilterKind = "text",
  options: {
    multiValue?: boolean;
    safeInUrl?: boolean;
    unit?: string;
    financial?: boolean;
    dependsOn?: string;
    defaultValue?: string;
    apiField?: string;
    permission?: string;
    source?: FilterField["source"];
    backendCapability?: FilterField["backendCapability"];
  } = {},
): FilterField => {
  const { source, backendCapability, ...fieldOptions } = options;
  return {
    key,
    label,
    kind,
    safeInUrl: true,
    source: source ?? "direct",
    backendCapability: backendCapability ?? "mock-only",
    ...fieldOptions,
  };
};

const schemas: Record<string, FilterSchema> = {
  companies: {
    fields: [
      f("company", "Company", "text", { safeInUrl: false }),
      f("tenant", "Tenant ID", "identifier", { safeInUrl: false }),
      f("subscription", "Subscription ID", "identifier", { safeInUrl: false }),
      f("slug", "Workspace slug", "text", { safeInUrl: false }),
      f("owner", "Owner", "text", { safeInUrl: false }),
      f("email", "Administrator email", "text", { safeInUrl: false }),
      f("plan", "Plan", "select"),
      f("status", "Lifecycle", "select"),
      f("registered", "Registration date", "date"),
      f("renewal", "Renewal date", "date"),
    ],
    quickFields: ["status", "plan"],
    searchFields: ["company", "tenant", "subscription", "id", "slug", "owner", "email", "plan"],
    queryInUrl: false,
    searchPlaceholder: "Search company, tenant ID, subscription ID, workspace, owner or email",
  },
  provisioning: {
    fields: [
      f("id", "Job ID", "identifier", { safeInUrl: false }),
      f("type", "Job type", "select"),
      f("tenant", "Company", "select", { source: "related" }),
      f("state", "Status", "select"),
      f("attemptsCount", "Attempts", "number"),
      f("queuedDate", "Queued date", "date"),
      f("duration", "Duration"),
      f("error", "Sanitized error", "text", { safeInUrl: false }),
    ],
    quickFields: ["state", "type", "tenant"],
    searchFields: ["id", "type", "tenant", "state", "slug", "error"],
    queryInUrl: false,
    searchPlaceholder: "Search job ID, company, workspace, or status",
  },
  identities: {
    fields: [
      f("name", "Name", "text", { safeInUrl: false }),
      f("email", "Email", "text", { safeInUrl: false }),
      f("mobile", "Mobile", "text", { safeInUrl: false }),
      f("company", "Company", "text", { safeInUrl: false }),
      f("slug", "Workspace", "text", { safeInUrl: false }),
      f("status", "Status", "select"),
      f("membership", "Company role", "select", { safeInUrl: false }),
      f("lastSeen", "Last active", "date", { safeInUrl: false }),
      f("identity", "Auth user ID", "identifier", { safeInUrl: false }),
      f("companies", "Membership count", "text", { safeInUrl: false }),
    ],
    quickFields: ["status", "company", "membership"],
    searchFields: ["name", "email", "mobile", "company", "slug", "membership", "identity"],
    queryInUrl: false,
    searchPlaceholder: "Search name, email, mobile, or company",
  },
  modules: {
    fields: [
      f("module", "Module"),
      f("key", "Module key"),
      f("category", "Category", "select"),
      f("description", "Workspace pages"),
      f("pages", "Pages", "number"),
      f("availability", "Availability", "select"),
      f("dependencies", "Grant rule"),
      f("plans", "Eligible plans", "select", { multiValue: true }),
    ],
    quickFields: ["category", "availability"],
    searchFields: ["module", "key", "category", "description", "availability"],
    searchPlaceholder: "Search module, key, category, or pages",
  },
  plans: {
    fields: [
      f("plan", "Plan"),
      f("price", "Catalog price", "number", { unit: "INR", financial: true, safeInUrl: false }),
      f("companies", "Companies", "number"),
      f("status", "Status", "select"),
    ],
    quickFields: ["status"],
    searchFields: ["plan", "price", "status"],
    searchPlaceholder: "Search plan, price, or status",
  },
  subscriptions: {
    fields: [
      f("id", "Subscription ID", "identifier", { safeInUrl: false }),
      f("tenant", "Tenant ID", "identifier", { safeInUrl: false }),
      f("company", "Company", "select", { safeInUrl: false, multiValue: true, source: "related" }),
      f("companyStatus", "Company lifecycle", "select", {
        dependsOn: "company",
        source: "related",
      }),
      f("companyRegistered", "Company registration date", "date", {
        dependsOn: "company",
        source: "related",
      }),
      f("plan", "Plan", "select"),
      f("interval", "Billing interval", "select"),
      f("amount", "Amount", "number", { unit: "INR", financial: true, safeInUrl: false }),
      f("status", "Lifecycle", "select"),
      f("period", "Billing period"),
      f("renewal", "Renewal date", "date"),
    ],
    quickFields: ["status", "plan", "interval"],
    searchFields: ["id", "subscription", "tenant", "companyId", "company", "slug", "plan", "interval", "status"],
    queryInUrl: false,
    searchPlaceholder: "Search subscription ID, tenant ID, company or plan",
  },
  billing: {
    fields: [
      f("number", "Invoice number", "identifier", { safeInUrl: false }),
      f("company", "Company", "select", { safeInUrl: false, multiValue: true, source: "related" }),
      f("tenant", "Tenant ID", "identifier", { safeInUrl: false }),
      f("subscription", "Subscription", "identifier", {
        safeInUrl: false,
        multiValue: true,
        dependsOn: "company",
        source: "related",
      }),
      f("plan", "Plan", "select"),
      f("total", "Invoice total", "number", { unit: "INR", financial: true, safeInUrl: false }),
      f("paid", "Paid amount", "number", { unit: "INR", financial: true, safeInUrl: false }),
      f("due", "Due date", "date"),
      f("status", "Invoice state", "select"),
    ],
    quickFields: ["status", "plan"],
    searchFields: ["number", "company", "tenant", "subscription", "plan", "email"],
    queryInUrl: false,
    searchPlaceholder: "Search invoice, company, tenant ID or subscription",
  },
  payments: {
    fields: [
      f("transaction", "Transaction", "identifier", { safeInUrl: false }),
      f("company", "Company", "select", { safeInUrl: false, multiValue: true, source: "related" }),
      f("invoice", "Billing invoice", "identifier", {
        safeInUrl: false,
        multiValue: true,
        dependsOn: "company",
        source: "related",
      }),
      f("provider", "Provider", "select", { safeInUrl: false }),
      f("amount", "Amount", "number", { unit: "INR", financial: true, safeInUrl: false }),
      f("currency", "Currency", "select"),
      f("status", "Payment state", "select"),
      f("date", "Payment date", "date"),
      f("providerRef", "Provider reference", "identifier", { safeInUrl: false }),
    ],
    quickFields: ["status", "currency"],
    searchFields: ["transaction", "company", "tenant", "subscription", "invoice", "providerRef"],
    queryInUrl: false,
    searchPlaceholder: "Search payment, company, tenant ID, invoice or subscription",
  },
  usage: {
    fields: [
      f("company", "Company", "text", { safeInUrl: false, source: "related" }),
      f("tenant", "Tenant ID", "identifier", { safeInUrl: false }),
      f("subscription", "Subscription ID", "identifier", { safeInUrl: false }),
      f("plan", "Plan", "select"),
      f("storageUsed", "Storage used (GB)", "number", { safeInUrl: false }),
      f("emailUsed", "Emails used", "number", { safeInUrl: false }),
      f("apiUsed", "API requests used", "number", { safeInUrl: false }),
      f("period", "Billing period", "select"),
      f("measured", "Measured date", "date"),
      f("alert", "Reported threshold", "select"),
    ],
    quickFields: ["plan", "alert"],
    searchFields: ["company", "tenant", "subscription", "plan", "period", "alert"],
    queryInUrl: false,
    searchPlaceholder: "Search company, tenant ID, subscription, plan, or period",
  },
  health: {
    fields: [
      f("service", "Service", "select"),
      f("endpoint", "Endpoint", "text", { safeInUrl: false }),
      f("status", "Health status", "select"),
      f("severity", "Severity", "select"),
      f("issue", "Issue", "text", { safeInUrl: false }),
    ],
    quickFields: ["status", "severity"],
    searchFields: ["service", "endpoint", "status", "severity", "issue"],
    queryInUrl: false,
    searchPlaceholder: "Search service, endpoint, status, or issue",
  },
  backups: {
    fields: [
      f("backup", "Backup"),
      f("kind", "Type", "select"),
      f("created", "Created date", "date"),
      f("scope", "Scope", "select"),
      f("status", "Status", "select"),
      f("severity", "Severity", "select"),
      f("retention", "Retention"),
      f("recovery", "Recovery readiness", "select"),
      f("size", "Size"),
      f("checksum", "Checksum"),
      f("source", "Evidence"),
      f("issue", "Issue", "text", { safeInUrl: false }),
    ],
    quickFields: ["kind", "status", "recovery"],
    searchFields: ["backup", "kind", "scope", "status", "severity", "recovery", "source", "issue", "checksum"],
    queryInUrl: false,
    searchPlaceholder: "Search backup, scope, status, recovery, or issue",
  },
  tickets: {
    fields: [
      f("id", "Ticket", "identifier", { safeInUrl: false }),
      f("subject", "Subject", "text", { safeInUrl: false }),
      f("company", "Company", "select", { safeInUrl: false, multiValue: true, source: "related" }),
      f("openedBy", "Opened by", "text", { safeInUrl: false }),
      f("assignee", "Assignee", "select", { safeInUrl: false }),
      f("status", "Status", "select"),
      f("created", "Created date", "date"),
      f("closed", "Closed date", "date"),
      f("category", "Category", "select"),
      f("priority", "Priority", "select"),
    ],
    quickFields: ["status", "assignee", "category", "company"],
    searchFields: ["id", "subject", "company", "openedBy", "assignee", "category"],
    queryInUrl: false,
    searchPlaceholder: "Search ticket ID, subject, company, or requester",
  },
  announcements: {
    fields: [
      f("title", "Announcement"),
      f("type", "Type", "select"),
      f("audience", "Audience", "select"),
      f("status", "State", "select"),
      f("scheduled", "Scheduled date", "date"),
      f("author", "Author", "select", { safeInUrl: false }),
      f("updated", "Updated date", "date"),
    ],
    quickFields: ["status", "type"],
    searchFields: ["id", "title", "type", "audience", "status"],
    queryInUrl: false,
    searchPlaceholder: "Search announcement, type, audience",
  },
  administrators: {
    fields: [
      f("name", "Administrator"),
      f("email", "Email", "text", { safeInUrl: false }),
      f("role", "Role", "select"),
      f("status", "Status", "select"),
      f("mfa", "MFA", "select"),
      f("lastLogin", "Last login", "date", { safeInUrl: false }),
    ],
    quickFields: ["status", "role", "mfa"],
    searchFields: ["name", "email", "role", "status"],
    queryInUrl: false,
    searchPlaceholder: "Search administrator, email, or role",
  },
  audit: {
    fields: [
      f("id", "Event reference", "identifier", { safeInUrl: false }),
      f("actor", "Actor", "select", { safeInUrl: false }),
      f("action", "Action", "select", { safeInUrl: false }),
      f("company", "Company", "text", { safeInUrl: false }),
      f("target", "Target", "text", { safeInUrl: false }),
      f("timestamp", "Event date", "date"),
      f("details", "Sanitized detail", "text", { safeInUrl: false }),
    ],
    quickFields: ["action"],
    searchFields: ["id", "actor", "action", "company", "target", "tenant"],
    searchPlaceholder: "Search event reference, actor, action",
    queryInUrl: false,
  },
  settings: {
    fields: [
      f("setting", "Setting"),
      f("current", "Current value"),
      f("capability", "Availability", "select"),
      f("state", "Configuration state", "select"),
      f("updated", "Updated date", "date"),
    ],
    quickFields: ["capability", "state"],
    searchFields: ["id", "setting", "current", "capability", "state"],
    queryInUrl: false,
    searchPlaceholder: "Search setting, availability, configuration state",
  },
};

export const filterSchemas = schemas;

export const operatorsByKind: Record<FilterKind, { value: FilterOperator; label: string }[]> = {
  text: [
    { value: "contains", label: "contains" },
    { value: "equals", label: "is" },
    { value: "does_not_contain", label: "does not contain" },
    { value: "starts_with", label: "starts with" },
    { value: "ends_with", label: "ends with" },
    { value: "not_equals", label: "is not" },
    { value: "is_empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  identifier: [
    { value: "equals", label: "is" },
    { value: "not_equals", label: "is not" },
    { value: "in", label: "is in list" },
    { value: "not_in", label: "is not in list" },
    { value: "is_empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  select: [
    { value: "equals", label: "is" },
    { value: "not_equals", label: "is not" },
    { value: "is_empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  date: [
    { value: "on", label: "is on" },
    { value: "before", label: "is before" },
    { value: "after", label: "is after" },
    { value: "between", label: "is between" },
    { value: "today", label: "is today" },
    { value: "yesterday", label: "is yesterday" },
    { value: "last_n_days", label: "is in the last N days" },
    { value: "next_n_days", label: "is in the next N days" },
    { value: "this_month", label: "is this month" },
    { value: "last_month", label: "is last month" },
    { value: "is_empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
  number: [
    { value: "equals", label: "is" },
    { value: "not_equals", label: "is not" },
    { value: "greater_than", label: "is greater than" },
    { value: "at_least", label: "is at least" },
    { value: "less_than", label: "is less than" },
    { value: "at_most", label: "is at most" },
    { value: "between", label: "is between" },
    { value: "is_empty", label: "is empty" },
    { value: "not_empty", label: "is not empty" },
  ],
};

export function operatorsForField(field: FilterField) {
  if (field.kind === "select" && field.multiValue)
    return [
      { value: "any_of" as const, label: "is any of" },
      { value: "none_of" as const, label: "is none of" },
      { value: "is_empty" as const, label: "is empty" },
      { value: "not_empty" as const, label: "is not empty" },
    ];
  if (field.kind === "number" && field.financial)
    return [
      { value: "equals" as const, label: "is" },
      { value: "greater_than" as const, label: "is greater than" },
      { value: "less_than" as const, label: "is less than" },
      { value: "between" as const, label: "is between" },
      { value: "is_empty" as const, label: "is empty" },
      { value: "not_empty" as const, label: "is not empty" },
    ];
  if (field.kind === "number" && field.unit === "%")
    return [
      { value: "greater_than" as const, label: "is above" },
      { value: "less_than" as const, label: "is below" },
      { value: "between" as const, label: "is between" },
      { value: "is_empty" as const, label: "is empty" },
      { value: "not_empty" as const, label: "is not empty" },
    ];
  return operatorsByKind[field.kind];
}

const valueOptionalOperators: FilterOperator[] = [
  "is_empty",
  "not_empty",
  "today",
  "yesterday",
  "this_month",
  "last_month",
];

export const makeFilterId = () => Math.random().toString(36).slice(2, 10);
export const isEmptyValue = (value: string | undefined) =>
  !value || ["—", "-", "â€”", "n/a", "not available"].includes(value.trim().toLowerCase());

export function quickOptions(rows: PlatformRow[], field: FilterField) {
  const values = rows.flatMap((row) => {
    const value = row[field.key] ?? "";
    return field.multiValue ? value.split(",").map((item) => item.trim()) : [value.trim()];
  });
  return [...new Set(values.filter((value) => !isEmptyValue(value)))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
}

function normalize(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function numberValue(value: string | undefined) {
  if (!value || isEmptyValue(value)) return null;
  const match = value.replaceAll(",", "").match(/-?\d+(?:\.\d+)?\s*[kK]?/);
  if (!match) return null;
  const numeric = Number(match[0].replace(/[kK]/g, ""));
  return Number.isFinite(numeric) ? numeric * (/[kK]/.test(match[0]) ? 1000 : 1) : null;
}

function minorUnits(value: string | undefined, allowSuffix = false) {
  if (!value || isEmptyValue(value)) return null;
  const source = value
    .replaceAll(",", "")
    .trim()
    .replace(/^[^\d-]*/, "");
  const match = (
    allowSuffix
      ? source.match(/^-?\d+(?:\.\d{1,2})?(?=\s|$)/)
      : source.match(/^-?\d+(?:\.\d{1,2})?$/)
  )?.[0];
  if (!match) return null;
  const negative = match.startsWith("-");
  const [whole, fraction = ""] = match.replace("-", "").split(".");
  const cents = BigInt(whole!) * 100n + BigInt((fraction + "00").slice(0, 2));
  return negative ? -cents : cents;
}

const platformTimeZone = "Asia/Kolkata";

function istDateKey(value: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: platformTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function istDayStart(dateKey: string) {
  return Date.parse(`${dateKey}T00:00:00+05:30`);
}

function shiftIstDate(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return dateKey;
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function dateValue(value: string | undefined) {
  if (!value || isEmptyValue(value)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return istDayStart(value);
  const time = Date.parse(value);
  if (!Number.isNaN(time)) return time;
  return parseIstDisplayDate(value);
}

const istMonths: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function parseIstDisplayDate(value: string) {
  const normalized = value.replace(/\u202f|\u00a0/g, " ").replace(/\s+/g, " ").trim();
  const match = normalized.match(
    /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})(?:, (\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m))?$/i,
  );
  if (!match) return null;
  const day = Number(match[1]);
  const month = istMonths[match[2]!.toLowerCase()];
  const year = Number(match[3]);
  if (month === undefined || !Number.isInteger(day) || !Number.isInteger(year)) return null;
  let hour = match[4] ? Number(match[4]) : 0;
  const minute = match[5] ? Number(match[5]) : 0;
  const second = match[6] ? Number(match[6]) : 0;
  const meridiem = match[7]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  const iso = `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}+05:30`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

export function matchesCondition(
  row: PlatformRow,
  condition: FilterCondition,
  schema: FilterSchema,
) {
  const field = schema.fields.find((item) => item.key === condition.field);
  if (!field) return false;
  const raw = row[field.key];
  if (condition.operator === "is_empty") return isEmptyValue(raw);
  if (condition.operator === "not_empty") return !isEmptyValue(raw);
  if (
    (isEmptyValue(raw) &&
      !(field.kind === "select" && field.multiValue && condition.operator === "none_of")) ||
    (!valueOptionalOperators.includes(condition.operator) && !condition.value.trim())
  )
    return false;

  if (field.kind === "number") {
    if (field.financial) {
      const actual = minorUnits(raw, true);
      const expected = minorUnits(condition.value);
      if (actual === null || expected === null) return false;
      if (condition.operator === "not_equals") return actual !== expected;
      if (condition.operator === "between") {
        const end = minorUnits(condition.valueTo);
        return end !== null && expected <= end && actual >= expected && actual <= end;
      }
      if (condition.operator === "greater_than") return actual > expected;
      if (condition.operator === "at_least") return actual >= expected;
      if (condition.operator === "less_than") return actual < expected;
      if (condition.operator === "at_most") return actual <= expected;
      return actual === expected;
    }
    const actual = numberValue(raw);
    const expected = Number(condition.value);
    if (actual === null || !Number.isFinite(expected)) return false;
    if (condition.operator === "not_equals") return actual !== expected;
    if (condition.operator === "between") {
      const end = Number(condition.valueTo);
      return Number.isFinite(end) && expected <= end && actual >= expected && actual <= end;
    }
    if (condition.operator === "greater_than") return actual > expected;
    if (condition.operator === "at_least") return actual >= expected;
    if (condition.operator === "less_than") return actual < expected;
    if (condition.operator === "at_most") return actual <= expected;
    return actual === expected;
  }
  if (field.kind === "date") {
    const actual = dateValue(raw);
    if (actual === null) return false;
    if (
      ["today", "yesterday", "last_n_days", "next_n_days", "this_month", "last_month"].includes(
        condition.operator,
      )
    ) {
      const todayKey = istDateKey(new Date());
      const today = istDayStart(todayKey);
      const tomorrow = istDayStart(shiftIstDate(todayKey, 1));
      const monthStart = istDayStart(`${todayKey.slice(0, 7)}-01`);
      const nextMonthStart = istDayStart(`${shiftIstDate(`${todayKey.slice(0, 7)}-01`, 32).slice(0, 7)}-01`);
      if (condition.operator === "today") return actual >= today && actual < tomorrow;
      if (condition.operator === "yesterday") return actual >= istDayStart(shiftIstDate(todayKey, -1)) && actual < today;
      if (condition.operator === "this_month")
        return actual >= monthStart && actual < nextMonthStart;
      if (condition.operator === "last_month") {
        const previousMonthStart = istDayStart(`${shiftIstDate(`${todayKey.slice(0, 7)}-01`, -1).slice(0, 7)}-01`);
        return actual >= previousMonthStart && actual < monthStart;
      }
      const days = Number(condition.value);
      if (!Number.isInteger(days) || days < 1 || days > 3650) return false;
      return condition.operator === "last_n_days"
        ? actual >= istDayStart(shiftIstDate(todayKey, 1 - days)) && actual < tomorrow
        : actual >= tomorrow && actual < istDayStart(shiftIstDate(todayKey, days + 1));
    }
    const expected = dateValue(condition.value);
    if (expected === null) return false;
    if (condition.operator === "between") {
      const end = dateValue(condition.valueTo);
      return end !== null && expected <= end && actual >= expected && actual <= end + 86_399_999;
    }
    if (condition.operator === "before") return actual < expected;
    if (condition.operator === "after") return actual > expected + 86_399_999;
    return actual >= expected && actual <= expected + 86_399_999;
  }
  const actual = normalize(raw ?? "");
  const expected = normalize(condition.value);
  if (field.kind === "select" && field.multiValue) {
    const actualValues = actual.split(",").map(normalize);
    const expectedValues = condition.value.split(",").map(normalize).filter(Boolean);
    if (condition.operator === "any_of")
      return expectedValues.some((value) => actualValues.includes(value));
    if (condition.operator === "none_of")
      return !expectedValues.some((value) => actualValues.includes(value));
  }
  if (
    field.kind === "identifier" &&
    (condition.operator === "in" || condition.operator === "not_in")
  ) {
    const values = condition.value.split(",").map(normalize).filter(Boolean);
    const hasMatch = values.includes(actual);
    return condition.operator === "in" ? hasMatch : !hasMatch;
  }
  if (condition.operator === "contains") return actual.includes(expected);
  if (condition.operator === "does_not_contain") return !actual.includes(expected);
  if (condition.operator === "starts_with") return actual.startsWith(expected);
  if (condition.operator === "ends_with") return actual.endsWith(expected);
  if (condition.operator === "not_equals") return actual !== expected;
  return actual === expected;
}

export function flattenConditions(groups: FilterGroup[]): FilterCondition[] {
  return groups.flatMap((group) => [...group.conditions, ...flattenConditions(group.groups ?? [])]);
}

export function mapFilterGroups(
  groups: FilterGroup[],
  update: (group: FilterGroup) => FilterGroup,
): FilterGroup[] {
  return groups.map((group) => {
    const next = update(group);
    return next.groups ? { ...next, groups: mapFilterGroups(next.groups, update) } : next;
  });
}

export function pruneEmptyGroups(groups: FilterGroup[]): FilterGroup[] {
  return groups.flatMap((group) => {
    const children = pruneEmptyGroups(group.groups ?? []);
    if (!group.conditions.length && !children.length) return [];
    const next = { ...group, conditions: group.conditions };
    if (children.length) next.groups = children;
    else delete next.groups;
    return [next];
  });
}

export function removeFilterGroup(groups: FilterGroup[], id: string): FilterGroup[] {
  return pruneEmptyGroups(
    groups.flatMap((group) =>
      group.id === id ? [] : [{ ...group, groups: removeFilterGroup(group.groups ?? [], id) }],
    ),
  );
}

function matchesGroup(row: PlatformRow, group: FilterGroup, schema: FilterSchema): boolean {
  const predicates = [
    ...group.conditions.map((condition) => () => matchesCondition(row, condition, schema)),
    ...(group.groups ?? []).map((child) => () => matchesGroup(row, child, schema)),
  ];
  if (!predicates.length) return true;
  return group.join === "and"
    ? predicates.every((matches) => matches())
    : predicates.some((matches) => matches());
}

export function filterRows(
  rows: PlatformRow[],
  schema: FilterSchema,
  query: string,
  quick: Record<string, string>,
  groups: FilterGroup[],
) {
  const search = normalize(query);
  return rows.filter((row) => {
    if (search && !schema.searchFields.some((key) => normalize(row[key] ?? "").includes(search)))
      return false;
    if (
      Object.entries(quick).some(([key, value]) => {
        if (!value) return false;
        const field = schema.fields.find((item) => item.key === key);
        if (!field) return true;
        const actual = normalize(row[key] ?? "");
        return field.multiValue
          ? !actual.split(",").map(normalize).includes(normalize(value))
          : actual !== normalize(value);
      })
    )
      return false;
    return groups.every((group) => matchesGroup(row, group, schema));
  });
}

export function validateGroups(groups: FilterGroup[], schema: FilterSchema) {
  for (const condition of flattenConditions(groups)) {
    const field = schema.fields.find((item) => item.key === condition.field);
    if (!field) return "Choose a supported filter field.";
    if (!operatorsForField(field).some((operator) => operator.value === condition.operator))
      return "Choose a supported operator for each field.";
    if (valueOptionalOperators.includes(condition.operator)) continue;
    if (!condition.value.trim()) return `Enter a value for ${field.label}.`;
    if (
      (condition.operator === "in" ||
        condition.operator === "not_in" ||
        condition.operator === "any_of" ||
        condition.operator === "none_of") &&
      !condition.value.split(",").some((value) => value.trim())
    )
      return `Choose at least one value for ${field.label}.`;
    if (field.kind === "number") {
      const from = field.financial ? minorUnits(condition.value) : Number(condition.value);
      if (from === null || (!field.financial && !Number.isFinite(from)))
        return field.financial
          ? `Enter a valid amount in ${field.unit ?? "currency"} with up to 2 decimal places for ${field.label}.`
          : `Enter a valid number for ${field.label}.`;
      if (condition.operator === "between") {
        const to = field.financial ? minorUnits(condition.valueTo) : Number(condition.valueTo);
        if (to === null || (!field.financial && !Number.isFinite(to)) || from > to)
          return `${field.label}: minimum must not exceed maximum.`;
      }
    }
    if (
      field.kind === "date" &&
      (condition.operator === "last_n_days" || condition.operator === "next_n_days")
    ) {
      const days = Number(condition.value);
      if (!Number.isInteger(days) || days < 1 || days > 3650)
        return `Enter a whole number of days from 1 to 3650 for ${field.label}.`;
      continue;
    }
    if (field.kind === "date") {
      const from = dateValue(condition.value);
      if (from === null) return `Enter a valid date for ${field.label}.`;
      if (condition.operator === "between") {
        const to = dateValue(condition.valueTo);
        if (to === null || from > to)
          return `${field.label}: start date must not be after end date.`;
      }
    }
  }
  return "";
}

export function safeGroups(groups: FilterGroup[], schema: FilterSchema) {
  const isSafe = (group: FilterGroup): boolean =>
    group.conditions.every((condition) =>
      schema.fields.some((field) => field.key === condition.field && field.safeInUrl !== false),
    ) && (group.groups ?? []).every(isSafe);
  const copy = (group: FilterGroup): FilterGroup => ({
    ...group,
    conditions: group.conditions.map((condition) => ({ ...condition })),
    ...(group.groups?.length ? { groups: group.groups.map(copy) } : {}),
  });
  return pruneEmptyGroups(groups.filter(isSafe).map(copy));
}

export function parseFilterGroups(value: string | null, schema: FilterSchema): FilterGroup[] {
  if (!value || value.length > 3500) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length > 8) return [];
    let totalGroups = 0;
    let totalConditions = 0;
    const parseNode = (raw: unknown, depth: number): FilterGroup | null => {
      if (!raw || typeof raw !== "object" || depth > 3 || totalGroups >= 8) return null;
      const group = raw as Partial<FilterGroup>;
      if (
        !Array.isArray(group.conditions) ||
        group.conditions.length > 12 ||
        (group.join !== "and" && group.join !== "or")
      )
        return null;
      totalGroups += 1;
      const conditions = group.conditions.map((rawCondition): FilterCondition | null => {
        if (!rawCondition || typeof rawCondition !== "object") return null;
        const condition = rawCondition as Partial<FilterCondition>;
        const field = schema.fields.find(
          (item) => item.key === condition.field && item.safeInUrl !== false,
        );
        const validOperator =
          field && operatorsForField(field).some((item) => item.value === condition.operator);
        if (
          !field ||
          !validOperator ||
          typeof condition.value !== "string" ||
          condition.value.length > 120 ||
          (condition.valueTo !== undefined &&
            (typeof condition.valueTo !== "string" || condition.valueTo.length > 120))
        )
          return null;
        totalConditions += 1;
        return {
          id: makeFilterId(),
          field: field.key,
          operator: condition.operator!,
          value: condition.value,
          ...(typeof condition.valueTo === "string" ? { valueTo: condition.valueTo } : {}),
        };
      });
      if (conditions.some((condition) => condition === null) || totalConditions > 24) return null;
      if (group.groups !== undefined && !Array.isArray(group.groups)) return null;
      const children = (group.groups ?? []).map((child) => parseNode(child, depth + 1));
      if (children.some((child) => child === null)) return null;
      const validChildren = children.filter((child): child is FilterGroup => child !== null);
      const validConditions = conditions.filter(
        (condition): condition is FilterCondition => condition !== null,
      );
      return validConditions.length || validChildren.length
        ? {
            id: makeFilterId(),
            join: group.join,
            conditions: validConditions,
            ...(validChildren.length ? { groups: validChildren } : {}),
          }
        : null;
    };
    const parsedGroups = parsed.map((raw) => parseNode(raw, 1));
    if (parsedGroups.some((group) => group === null) || totalGroups > 8 || totalConditions > 24)
      return [];
    const groups = parsedGroups.filter((group): group is FilterGroup => group !== null);
    return validateGroups(groups, schema) ? [] : groups;
  } catch {
    return [];
  }
}
