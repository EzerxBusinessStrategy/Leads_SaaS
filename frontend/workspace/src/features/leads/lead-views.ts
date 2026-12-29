import type { DemoRecord } from "../workspace/mock-data";

export const leadStages = [
  "Pending",
  "Contacted",
  "Qualified",
  "Demonstration",
  "Negotiation",
  "Quotation",
  "Converted",
] as const;

export const leadOriginOptions = ["Manual entry", "Website", "Referral", "Event", "Partner"] as const;

export const leadDirectionOptions = ["Inbound", "Outbound"] as const;
export type LeadDirection = (typeof leadDirectionOptions)[number];

export function leadDirectionValue(value: string | undefined): LeadDirection {
  return value === "Outbound" ? "Outbound" : "Inbound";
}

export type LeadDatePreset = "All time" | "Today" | "Last 7 days" | "Last 30 days";

export const leadDatePresets: ReadonlyArray<{ value: LeadDatePreset; label: string }> = [
  { value: "All time", label: "All time" },
  { value: "Today", label: "Today" },
  { value: "Last 7 days", label: "7 days" },
  { value: "Last 30 days", label: "30 days" },
];

export const leadPageSizes = ["10", "20", "30", "50", "All"] as const;

/** Unique values in first-seen order, ignoring empty entries. */
export function uniqueValues(values: ReadonlyArray<string | undefined>): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))));
}

/** Canonical stages first, then any other status already stored on a lead. */
export function leadStatusOptions(leads: DemoRecord[], stages: ReadonlyArray<string> = leadStages): string[] {
  const known: string[] = [...stages];
  const extras = uniqueValues(leads.map((lead) => lead.status)).filter((status) => !known.includes(status));
  return [...known, ...extras.sort((a, b) => a.localeCompare(b))];
}

export function leadOriginChoices(leads: DemoRecord[]): string[] {
  const known: string[] = [...leadOriginOptions];
  const extras = uniqueValues(leads.map((lead) => lead.leadDetails?.origin)).filter(
    (origin) => !known.includes(origin),
  );
  return [...known, ...extras.sort((a, b) => a.localeCompare(b))];
}

export function localCalendarDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Whether a lead was created inside the chosen preset, using the viewer's local calendar. */
export function createdWithinPreset(
  createdAt: string | undefined,
  preset: LeadDatePreset,
  now: Date = new Date(),
): boolean {
  if (preset === "All time") return true;
  if (!createdAt) return false;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (preset === "Today") {
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return created >= start && created < end;
  }
  start.setDate(start.getDate() - (preset === "Last 7 days" ? 6 : 29));
  return created >= start;
}

export type FollowUpGroups = {
  overdue: DemoRecord[];
  today: DemoRecord[];
  upcoming: DemoRecord[];
};

/** Splits scheduled follow-ups by calendar day, each group sorted by date then lead code. */
export function groupFollowUps(leads: DemoRecord[], today: string): FollowUpGroups {
  const scheduled = leads
    .filter((lead): lead is DemoRecord & { followUp: { action: string; date: string } } => Boolean(lead.followUp))
    .sort((a, b) => a.followUp.date.localeCompare(b.followUp.date) || a.id.localeCompare(b.id));
  return {
    overdue: scheduled.filter((lead) => lead.followUp.date < today),
    today: scheduled.filter((lead) => lead.followUp.date === today),
    upcoming: scheduled.filter((lead) => lead.followUp.date > today),
  };
}

export type PipelineColumn = { stage: string; rows: DemoRecord[]; value: number };

/** One column per stage, in order, with the exact sum of lead values (kept in minor units). */
export function pipelineColumns(leads: DemoRecord[], stages: ReadonlyArray<string>): PipelineColumn[] {
  return stages.map((stage) => {
    const rows = leads.filter((lead) => lead.status === stage);
    const cents = rows.reduce((total, lead) => total + Math.round(lead.amount * 100), 0);
    return { stage, rows, value: cents / 100 };
  });
}
