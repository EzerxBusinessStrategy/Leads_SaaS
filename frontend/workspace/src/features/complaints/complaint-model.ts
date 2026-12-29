export const complaintStatuses = ["open", "in_progress", "waiting", "resolved", "closed"] as const;
export type ComplaintStatus = (typeof complaintStatuses)[number];

export const complaintCategories = ["Service", "Product", "Billing", "Delivery", "Other"] as const;
export type ComplaintCategory = (typeof complaintCategories)[number];

export type ComplaintListItem = {
  id: string;
  subject: string;
  category: string;
  status: string;
  complainantName: string;
  complainantEmail: string;
  leadCode: string | null;
  leadName: string | null;
  assignee: string;
  updatedAt: string;
};

export function isComplaintStatus(value: string): value is ComplaintStatus {
  return (complaintStatuses as readonly string[]).includes(value);
}

export function complaintStatusLabel(status: string) {
  if (!isComplaintStatus(status)) return status;
  switch (status) {
    case "open":
      return "Open";
    case "in_progress":
      return "In progress";
    case "waiting":
      return "Waiting on lead";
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

export function complaintStatusTone(status: string) {
  if (!isComplaintStatus(status)) return "neutral";
  switch (status) {
    case "open":
      return "attention";
    case "in_progress":
      return "neutral";
    case "waiting":
      return "attention";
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

export function formatComplaintTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function complaintLeadLabel(complaint: Pick<ComplaintListItem, "leadCode" | "leadName" | "complainantName">) {
  if (complaint.leadCode) {
    return complaint.leadName ? `${complaint.leadCode} · ${complaint.leadName}` : complaint.leadCode;
  }
  return complaint.complainantName;
}

export function sortComplaintsNewest<T extends Pick<ComplaintListItem, "updatedAt" | "id">>(complaints: T[]) {
  return [...complaints].sort((left, right) => {
    const delta = Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
    if (delta !== 0) return delta;
    return right.id.localeCompare(left.id);
  });
}

export function complaintAssignees(complaints: Array<Pick<ComplaintListItem, "assignee">>) {
  return [...new Set(complaints.map((complaint) => complaint.assignee).filter(Boolean))].sort((left, right) =>
    left.localeCompare(right),
  );
}

export function filterComplaints<T extends ComplaintListItem>(
  complaints: T[],
  filters: { search: string; status: string; category: string; assignee?: string; currentUserName?: string },
) {
  const search = filters.search.trim().toLowerCase();
  const assignee = filters.assignee ?? "all";
  return complaints.filter((complaint) => {
    if (filters.status !== "all" && complaint.status !== filters.status) return false;
    if (filters.category !== "all" && complaint.category !== filters.category) return false;
    if (assignee === "unassigned" && complaint.assignee !== "Unassigned") return false;
    if (assignee === "mine" && complaint.assignee !== (filters.currentUserName ?? "")) return false;
    if (assignee !== "all" && assignee !== "unassigned" && assignee !== "mine" && complaint.assignee !== assignee) {
      return false;
    }
    if (!search) return true;
    const haystack = [
      complaint.id,
      complaint.subject,
      complaint.complainantName,
      complaint.complainantEmail,
      complaint.leadCode ?? "",
      complaint.leadName ?? "",
      complaint.assignee,
      complaint.category,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(search);
  });
}

export function complaintCounts(complaints: Array<Pick<ComplaintListItem, "status">>) {
  return {
    all: complaints.length,
    open: complaints.filter((complaint) => complaint.status === "open").length,
    in_progress: complaints.filter((complaint) => complaint.status === "in_progress").length,
    waiting: complaints.filter((complaint) => complaint.status === "waiting").length,
    resolved: complaints.filter((complaint) => complaint.status === "resolved").length,
    closed: complaints.filter((complaint) => complaint.status === "closed").length,
  };
}
