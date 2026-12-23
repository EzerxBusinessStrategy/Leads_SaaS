export type WorkspaceAccessMode = "full" | "read_only" | "blocked";

export type WorkspaceState = {
  status: string;
  access: WorkspaceAccessMode;
  expired: boolean;
  writeAllowed: boolean;
  usageRestricted: boolean;
  usageDetail: string | null;
  planName: string;
  renewalAt: string | null;
  graceEndsAt: string | null;
  daysToRenewal: number | null;
  reminder: boolean;
  support: { productName: string; email: string; phone: string; website: string };
  defaults: { locale: string; timezone: string; currency: string };
};

export type WorkspaceNotice = { id: string; tone: "info" | "warning" | "danger"; title: string; body: string };

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

function nullableText(value: unknown) {
  return value === null || value === undefined ? null : text(value);
}

/** Reads the subscription state the API attaches to the signed-in session, or null when it is absent or malformed. */
export function parseWorkspaceState(value: unknown): WorkspaceState | null {
  const row = record(value);
  const support = record(row?.support);
  const defaults = record(row?.defaults);
  if (!row || !support || !defaults) return null;
  const access = row.access;
  if (access !== "full" && access !== "read_only" && access !== "blocked") return null;
  const status = text(row.status);
  const planName = text(row.planName);
  const supportEmail = text(support.email);
  const supportPhone = text(support.phone);
  const supportWebsite = text(support.website);
  const productName = text(support.productName);
  const locale = text(defaults.locale);
  const timezone = text(defaults.timezone);
  const currency = text(defaults.currency);
  if (
    !status ||
    planName === null ||
    supportEmail === null ||
    supportPhone === null ||
    supportWebsite === null ||
    productName === null ||
    !locale ||
    !timezone ||
    !currency ||
    typeof row.expired !== "boolean" ||
    typeof row.writeAllowed !== "boolean" ||
    typeof row.usageRestricted !== "boolean" ||
    typeof row.reminder !== "boolean"
  ) {
    return null;
  }
  const days = row.daysToRenewal;
  return {
    status,
    access,
    expired: row.expired,
    writeAllowed: row.writeAllowed,
    usageRestricted: row.usageRestricted,
    usageDetail: nullableText(row.usageDetail),
    planName,
    renewalAt: nullableText(row.renewalAt),
    graceEndsAt: nullableText(row.graceEndsAt),
    daysToRenewal: typeof days === "number" && Number.isInteger(days) ? days : null,
    reminder: row.reminder,
    support: { productName, email: supportEmail, phone: supportPhone, website: supportWebsite },
    defaults: { locale, timezone, currency },
  };
}

export function formatNoticeDate(value: string | null, state: WorkspaceState) {
  if (!value) return "the renewal date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(state.defaults.locale, { dateStyle: "medium", timeZone: state.defaults.timezone }).format(
      date,
    );
  } catch {
    return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(date);
  }
}

export function supportLine(state: WorkspaceState) {
  const parts = [state.support.email, state.support.phone, state.support.website].filter(Boolean);
  return parts.length ? `Contact ${state.support.productName || "support"}: ${parts.join(" · ")}.` : "Contact your platform administrator.";
}

/** Notices the workspace shows for the current subscription and usage state, most severe first. */
export function workspaceNotices(state: WorkspaceState): WorkspaceNotice[] {
  const notices: WorkspaceNotice[] = [];
  const contact = supportLine(state);
  if (state.access === "read_only") {
    notices.push({
      id: "read-only",
      tone: "danger",
      title: "Workspace is read-only",
      body: `The ${state.planName} subscription lapsed, so records can be viewed but not changed. ${contact}`,
    });
  } else if (state.expired) {
    notices.push({
      id: "grace",
      tone: "warning",
      title: "Subscription payment is overdue",
      body: `The workspace becomes read-only after ${formatNoticeDate(state.graceEndsAt, state)}. ${contact}`,
    });
  } else if (state.reminder) {
    const days = state.daysToRenewal;
    const when = days === null ? "soon" : days <= 0 ? "today" : days === 1 ? "in 1 day" : `in ${days} days`;
    notices.push({
      id: "reminder",
      tone: "info",
      title: state.status === "trial" ? `Trial ends ${when}` : `Subscription renews ${when}`,
      body: `${state.status === "trial" ? "The trial" : "The current period"} ends on ${formatNoticeDate(state.renewalAt, state)}. ${contact}`,
    });
  }
  if (state.usageRestricted && state.access === "full") {
    notices.push({
      id: "usage",
      tone: "danger",
      title: "Plan limit reached",
      body: `${state.usageDetail ?? "A plan limit has been exceeded."} Changes are paused. ${contact}`,
    });
  }
  return notices;
}
