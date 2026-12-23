import { leadDirections, type LeadDirection, type LeadFollowUp } from "./tenant-input.js";

export type TenantLead = {
  code: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  organization: string;
  purpose: string;
  requestFor: string;
  address: string;
  countryIso: string;
  origin: string;
  leadDirection: LeadDirection;
  whatsappStatus: string;
  status: string;
  ownerRef: string;
  ownerName: string;
  amount: string;
  followUp: LeadFollowUp | null;
  journeyArchivedAt: string | null;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TenantPayment = {
  code: string;
  name: string;
  detail: string;
  status: string;
  ownerRef: string;
  ownerName: string;
  amount: string;
  leadCode: string | null;
  taxInvoiceCode: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DashboardStage = { status: string; count: number; value: string };

export type DashboardSummary = {
  timezone: string;
  today: string;
  generatedAt: string;
  totalLeads: number;
  matchingLeads: number;
  openOpportunities: number;
  convertedLeads: number;
  conversionRate: number;
  pipelineValue: string;
  filterOptions: {
    owners: Array<{ ref: string; name: string }>;
    statuses: string[];
    sources: string[];
  };
  stages: DashboardStage[];
  followUps: {
    total: number;
    overdue: number;
    today: number;
    upcoming: number;
    mine: TenantLead[];
    team: TenantLead[];
  };
  recent: TenantLead[];
  paymentsReceived: string | null;
};

export type JsonRecord = Record<string, unknown>;

export function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

export function str(record: JsonRecord, key: string): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

export function count(record: JsonRecord, key: string): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parseTenantLead(value: unknown): TenantLead | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const followUpValue = record.followUp;
  let followUp: LeadFollowUp | null = null;
  if (followUpValue !== null && followUpValue !== undefined) {
    const followUpRecord = asRecord(followUpValue);
    const action = followUpRecord ? str(followUpRecord, "action") : null;
    const date = followUpRecord ? str(followUpRecord, "date") : null;
    if (action === null || date === null) return null;
    followUp = { action, date };
  }
  const fields = {
    code: str(record, "code"),
    firstName: str(record, "firstName"),
    lastName: str(record, "lastName"),
    email: str(record, "email"),
    phone: str(record, "phone"),
    organization: str(record, "organization"),
    purpose: str(record, "purpose"),
    requestFor: str(record, "requestFor"),
    address: str(record, "address"),
    countryIso: str(record, "countryIso"),
    origin: str(record, "origin"),
    whatsappStatus: str(record, "whatsappStatus"),
    status: str(record, "status"),
    ownerRef: str(record, "ownerRef"),
    ownerName: str(record, "ownerName"),
    amount: str(record, "amount"),
    createdAt: str(record, "createdAt"),
    updatedAt: str(record, "updatedAt"),
  };
  if (Object.values(fields).some((field) => field === null) || typeof record.deleted !== "boolean") {
    return null;
  }
  const directionValue = record.leadDirection;
  const leadDirection =
    directionValue === undefined || directionValue === null
      ? "Inbound"
      : leadDirections.find((value) => value === directionValue);
  if (!leadDirection) return null;
  const archived = record.journeyArchivedAt;
  return {
    ...(fields as { [Key in keyof typeof fields]: string }),
    leadDirection,
    followUp,
    journeyArchivedAt: typeof archived === "string" ? archived : null,
    deleted: record.deleted,
  };
}

export function parseTenantLeadList(value: unknown): TenantLead[] | null {
  const rows = parseJson(value);
  if (!Array.isArray(rows)) return null;
  const leads: TenantLead[] = [];
  for (const row of rows) {
    const lead = parseTenantLead(row);
    if (!lead) return null;
    leads.push(lead);
  }
  return leads;
}

export function parseTenantPayment(value: unknown): TenantPayment | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const fields = {
    code: str(record, "code"),
    name: str(record, "name"),
    detail: str(record, "detail"),
    status: str(record, "status"),
    ownerRef: str(record, "ownerRef"),
    ownerName: str(record, "ownerName"),
    amount: str(record, "amount"),
    createdAt: str(record, "createdAt"),
    updatedAt: str(record, "updatedAt"),
  };
  if (Object.values(fields).some((field) => field === null)) return null;
  return {
    ...(fields as { [Key in keyof typeof fields]: string }),
    leadCode: str(record, "leadCode"),
    taxInvoiceCode: str(record, "taxInvoiceCode"),
  };
}

export function parseTenantPaymentList(value: unknown): TenantPayment[] | null {
  const rows = parseJson(value);
  if (!Array.isArray(rows)) return null;
  const payments: TenantPayment[] = [];
  for (const row of rows) {
    const payment = parseTenantPayment(row);
    if (!payment) return null;
    payments.push(payment);
  }
  return payments;
}

function strings(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
    ? (value as string[])
    : null;
}

export function parseDashboardSummary(value: unknown): DashboardSummary | null {
  const record = asRecord(parseJson(value));
  const options = record ? asRecord(record.filterOptions) : null;
  const followUps = record ? asRecord(record.followUps) : null;
  if (!record || !options || !followUps) return null;

  const owners: Array<{ ref: string; name: string }> = [];
  if (!Array.isArray(options.owners)) return null;
  for (const owner of options.owners) {
    const ownerRecord = asRecord(owner);
    const ref = ownerRecord ? str(ownerRecord, "ref") : null;
    const name = ownerRecord ? str(ownerRecord, "name") : null;
    if (ref === null || name === null) return null;
    owners.push({ ref, name });
  }
  const statuses = strings(options.statuses);
  const sources = strings(options.sources);

  const stages: DashboardStage[] = [];
  if (!Array.isArray(record.stages)) return null;
  for (const stage of record.stages) {
    const stageRecord = asRecord(stage);
    const status = stageRecord ? str(stageRecord, "status") : null;
    const stageCount = stageRecord ? count(stageRecord, "count") : null;
    const stageValue = stageRecord ? str(stageRecord, "value") : null;
    if (status === null || stageCount === null || stageValue === null) return null;
    stages.push({ status, count: stageCount, value: stageValue });
  }

  const mine = parseTenantLeadList(followUps.mine);
  const team = parseTenantLeadList(followUps.team);
  const recent = parseTenantLeadList(record.recent);
  const received = record.paymentsReceived;
  const numbers = {
    totalLeads: count(record, "totalLeads"),
    matchingLeads: count(record, "matchingLeads"),
    openOpportunities: count(record, "openOpportunities"),
    convertedLeads: count(record, "convertedLeads"),
    conversionRate: count(record, "conversionRate"),
    followTotal: count(followUps, "total"),
    followOverdue: count(followUps, "overdue"),
    followToday: count(followUps, "today"),
    followUpcoming: count(followUps, "upcoming"),
  };
  const timezone = str(record, "timezone");
  const today = str(record, "today");
  const generatedAt = str(record, "generatedAt");
  const pipelineValue = str(record, "pipelineValue");
  if (
    Object.values(numbers).some((number) => number === null) ||
    timezone === null ||
    today === null ||
    generatedAt === null ||
    pipelineValue === null ||
    !statuses ||
    !sources ||
    !mine ||
    !team ||
    !recent ||
    !(received === null || typeof received === "string")
  ) {
    return null;
  }
  const checked = numbers as { [Key in keyof typeof numbers]: number };
  return {
    timezone,
    today,
    generatedAt,
    totalLeads: checked.totalLeads,
    matchingLeads: checked.matchingLeads,
    openOpportunities: checked.openOpportunities,
    convertedLeads: checked.convertedLeads,
    conversionRate: checked.conversionRate,
    pipelineValue,
    filterOptions: { owners, statuses, sources },
    stages,
    followUps: {
      total: checked.followTotal,
      overdue: checked.followOverdue,
      today: checked.followToday,
      upcoming: checked.followUpcoming,
      mine,
      team,
    },
    recent,
    paymentsReceived: received,
  };
}
