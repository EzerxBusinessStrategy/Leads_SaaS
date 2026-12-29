export const supportStatuses = ["open", "waiting", "resolved", "closed"] as const;
export type SupportStatus = (typeof supportStatuses)[number];

export const supportPriorities = ["low", "normal", "high"] as const;
export type SupportPriority = (typeof supportPriorities)[number];

export const supportCategories = ["Billing", "Onboarding", "Access", "Technical", "Other"] as const;
export type SupportCategory = (typeof supportCategories)[number];

export type SupportListItem = {
  id: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  assignee: string;
  updatedAt: string;
};

export function isSupportStatus(value: string): value is SupportStatus {
  return (supportStatuses as readonly string[]).includes(value);
}

export function isSupportPriority(value: string): value is SupportPriority {
  return (supportPriorities as readonly string[]).includes(value);
}

export function supportStatusLabel(status: string) {
  if (!isSupportStatus(status)) return status;
  switch (status) {
    case "open":
      return "Open";
    case "waiting":
      return "Waiting";
    case "resolved":
      return "Resolved";
    case "closed":
      return "Closed";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function supportStatusTone(status: string) {
  if (!isSupportStatus(status)) return "neutral";
  switch (status) {
    case "open":
      return "attention";
    case "waiting":
      return "neutral";
    case "resolved":
      return "positive";
    case "closed":
      return "muted";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function supportPriorityLabel(priority: string) {
  if (!isSupportPriority(priority)) return priority;
  switch (priority) {
    case "low":
      return "Low";
    case "normal":
      return "Normal";
    case "high":
      return "High";
    default: {
      const exhaustive: never = priority;
      return exhaustive;
    }
  }
}

export function supportPriorityTone(priority: string) {
  if (!isSupportPriority(priority)) return "neutral";
  switch (priority) {
    case "low":
      return "muted";
    case "normal":
      return "neutral";
    case "high":
      return "attention";
    default: {
      const exhaustive: never = priority;
      return exhaustive;
    }
  }
}

export function formatSupportTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function supportCounts(tickets: SupportListItem[]) {
  return {
    all: tickets.length,
    open: tickets.filter((ticket) => ticket.status === "open").length,
    waiting: tickets.filter((ticket) => ticket.status === "waiting").length,
    resolved: tickets.filter((ticket) => ticket.status === "resolved").length,
    closed: tickets.filter((ticket) => ticket.status === "closed").length,
  };
}

export function filterSupportTickets(
  tickets: SupportListItem[],
  filters: { search: string; status: string; priority: string; category?: string },
) {
  const query = filters.search.trim().toLowerCase();
  const category = filters.category ?? "all";
  return tickets.filter((ticket) => {
    if (filters.status !== "all" && ticket.status !== filters.status) return false;
    if (filters.priority !== "all" && ticket.priority !== filters.priority) return false;
    if (category !== "all" && ticket.category !== category) return false;
    if (!query) return true;
    return [ticket.id, ticket.subject, ticket.category, ticket.assignee, ticket.status, ticket.priority]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });
}
