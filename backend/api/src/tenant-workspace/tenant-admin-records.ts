export type TenantWorkspaceUser = {
  id: string;
  name: string;
  email: string;
  role: "company_admin" | "employee";
  featurePaths: string[];
};

export const activityModules = [
  "Admin",
  "Leads",
  "Customers",
  "Sales documents",
  "Finance",
  "Operations",
  "Support",
  "Workspace",
] as const;

export type ActivityModule = (typeof activityModules)[number];

export type TenantActivityEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  module: string;
};

export type TenantActivityPage = {
  events: TenantActivityEvent[];
  total: number;
  limit: number;
  offset: number;
  actors: string[];
  actions: string[];
};

export type TenantApiLogEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
};

export type TenantApiLogPage = {
  events: TenantApiLogEvent[];
  total: number;
  limit: number;
  offset: number;
  actors: string[];
  methods: string[];
};

export type TenantSignatureStamp = {
  id: string;
  label: string;
  fileName: string;
  isDefault: boolean;
  preview: string;
};

export function parseTenantUsers(value: unknown): TenantWorkspaceUser[] | null {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.users)) return null;
  const users = row.users.map(parseUser);
  return users.every((user): user is TenantWorkspaceUser => user !== null) ? users : null;
}

export function parseTenantUser(value: unknown): TenantWorkspaceUser | null {
  return parseUser(typeof value === "string" ? parseJson(value) : value);
}

export function parseTenantActivity(value: unknown): TenantActivityEvent[] | null {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.events)) return null;
  const events = row.events.map(parseEvent);
  return events.every((event): event is TenantActivityEvent => event !== null) ? events : null;
}

export function parseTenantActivityPage(value: unknown): TenantActivityPage | null {
  const row = asRecord(value);
  const events = parseTenantActivity(value);
  if (!row || !events) return null;
  if (
    typeof row.total !== "number" ||
    !Number.isInteger(row.total) ||
    row.total < 0 ||
    typeof row.limit !== "number" ||
    !Number.isInteger(row.limit) ||
    typeof row.offset !== "number" ||
    !Number.isInteger(row.offset) ||
    !isStringList(row.actors) ||
    !isStringList(row.actions)
  ) {
    return null;
  }
  return {
    events,
    total: row.total,
    limit: row.limit,
    offset: row.offset,
    actors: row.actors,
    actions: row.actions,
  };
}

export function parseTenantApiLogPage(value: unknown): TenantApiLogPage | null {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.events)) return null;
  const events = row.events.map(parseApiLogEvent);
  if (!events.every((event): event is TenantApiLogEvent => event !== null)) return null;
  if (
    typeof row.total !== "number" ||
    !Number.isInteger(row.total) ||
    row.total < 0 ||
    typeof row.limit !== "number" ||
    !Number.isInteger(row.limit) ||
    typeof row.offset !== "number" ||
    !Number.isInteger(row.offset) ||
    !isStringList(row.actors) ||
    !isStringList(row.methods)
  ) {
    return null;
  }
  return {
    events,
    total: row.total,
    limit: row.limit,
    offset: row.offset,
    actors: row.actors,
    methods: row.methods,
  };
}

export function parseTenantSignatures(value: unknown): TenantSignatureStamp[] | null {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.stamps)) return null;
  const stamps = row.stamps.map(parseStamp);
  return stamps.every((stamp): stamp is TenantSignatureStamp => stamp !== null) ? stamps : null;
}

export function parseTenantSignature(value: unknown): TenantSignatureStamp | null {
  return parseStamp(typeof value === "string" ? parseJson(value) : value);
}

function parseUser(value: unknown): TenantWorkspaceUser | null {
  const row = asRecord(value);
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.name !== "string" ||
    typeof row.email !== "string" ||
    (row.role !== "company_admin" && row.role !== "employee") ||
    !Array.isArray(row.featurePaths) ||
    row.featurePaths.some((path) => typeof path !== "string")
  ) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    featurePaths: row.featurePaths,
  };
}

function parseEvent(value: unknown): TenantActivityEvent | null {
  const row = asRecord(value);
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.occurredAt !== "string" ||
    typeof row.actor !== "string" ||
    typeof row.action !== "string" ||
    typeof row.target !== "string" ||
    typeof row.detail !== "string"
  ) {
    return null;
  }
  return {
    id: row.id,
    occurredAt: row.occurredAt,
    actor: row.actor,
    action: row.action,
    target: row.target,
    detail: row.detail,
    module: activityModule(row.action, row.target),
  };
}

function parseApiLogEvent(value: unknown): TenantApiLogEvent | null {
  const row = asRecord(value);
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.occurredAt !== "string" ||
    typeof row.actor !== "string" ||
    typeof row.method !== "string" ||
    typeof row.path !== "string" ||
    typeof row.statusCode !== "number" ||
    !Number.isInteger(row.statusCode) ||
    typeof row.durationMs !== "number" ||
    !Number.isInteger(row.durationMs)
  ) {
    return null;
  }
  return {
    id: row.id,
    occurredAt: row.occurredAt,
    actor: row.actor,
    method: row.method,
    path: row.path,
    statusCode: row.statusCode,
    durationMs: row.durationMs,
  };
}

function parseStamp(value: unknown): TenantSignatureStamp | null {
  const row = asRecord(value);
  if (
    !row ||
    typeof row.id !== "string" ||
    typeof row.label !== "string" ||
    typeof row.fileName !== "string" ||
    typeof row.isDefault !== "boolean" ||
    typeof row.preview !== "string" ||
    !row.preview.startsWith("data:image/png;base64,")
  ) {
    return null;
  }
  const preview = `data:image/png;base64,${row.preview.slice("data:image/png;base64,".length).replace(/\s+/g, "")}`;
  if (preview === "data:image/png;base64,") return null;
  return {
    id: row.id,
    label: row.label,
    fileName: row.fileName,
    isDefault: row.isDefault,
    preview,
  };
}

export function activityModule(action: string, target: string): ActivityModule {
  const text = `${action} ${target}`.toLowerCase();
  if (text.includes("signature") || text.includes("user") || text.includes("access")) return "Admin";
  if (text.includes("lead") || text.includes("outreach")) return "Leads";
  if (text.includes("customer") || text.includes("catalog") || text.includes("contact")) return "Customers";
  if (
    text.includes("quotation") ||
    text.includes("proforma") ||
    text.includes("invoice") ||
    text.includes("credit")
  ) {
    return "Sales documents";
  }
  if (text.includes("payment") || text.includes("receipt")) return "Finance";
  if (text.includes("challan") || text.includes("order") || text.includes("waybill")) return "Operations";
  if (text.includes("support") || text.includes("ticket")) return "Support";
  return "Workspace";
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  return row as Record<string, unknown>;
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
