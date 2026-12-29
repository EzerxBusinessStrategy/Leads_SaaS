import { readText } from "./tenant-input.js";

const categories = new Set(["Service", "Product", "Billing", "Delivery", "Other"]);
const statuses = new Set(["open", "in_progress", "waiting", "resolved", "closed"]);
const complaintCodePattern = /^CMP-\d{6}$/;
const leadCodePattern = /^LD-\d{1,12}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isComplaintCode = (value: string) => complaintCodePattern.test(value);

export function readComplaintSlug(value: string) {
  const slug = value.trim().toLowerCase();
  if (!slug || slug.length > 80 || !slugPattern.test(slug)) return null;
  return slug;
}

function readEmail(value: unknown) {
  const email = readText(value, 254)?.toLowerCase() ?? "";
  if (!email || !emailPattern.test(email)) return null;
  return email;
}

export function readLeadCode(value: unknown) {
  const leadCode = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!leadCode) return null;
  if (!leadCodePattern.test(leadCode)) return null;
  return leadCode;
}

export function readPublicComplaintCreate(body: Record<string, unknown>) {
  if (typeof body.companyWebsite === "string" && body.companyWebsite.trim()) {
    return "The complaint could not be saved. Check the values and try again.";
  }
  const name = readText(body.name, 100);
  const email = readEmail(body.email);
  const phone = typeof body.phone === "string" ? (readText(body.phone, 40) ?? "") : "";
  const subject = readText(body.subject, 160);
  const description = readText(body.description, 2000);
  const category = typeof body.category === "string" && categories.has(body.category) ? body.category : null;
  const rawLeadCode = typeof (body.leadCode ?? body.leadId) === "string" ? String(body.leadCode ?? body.leadId).trim() : "";
  const leadCode = readLeadCode(rawLeadCode);
  if (!name) return "Enter your name.";
  if (!rawLeadCode) return "Enter your lead ID. Tracking needs this ID.";
  if (!leadCode) return "Enter a valid lead ID such as LD-000001.";
  if (!email) return "Enter a valid email.";
  if (typeof body.phone === "string" && body.phone.trim() && !phone) return "Enter a valid phone number.";
  if (!subject) return "Enter a complaint subject.";
  if (!description) return "Describe the complaint.";
  if (!category) return "Select a complaint category.";
  return { name, email, phone, subject, description, category, leadCode };
}

export function readPublicComplaintLookup(body: Record<string, unknown>) {
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const email = readEmail(body.email);
  const rawLeadCode = typeof (body.leadCode ?? body.leadId) === "string" ? String(body.leadCode ?? body.leadId).trim() : "";
  const leadCode = readLeadCode(rawLeadCode);
  if (!isComplaintCode(code)) return "Enter a valid complaint number.";
  if (!rawLeadCode) return "Enter your lead ID. Tracking needs this ID.";
  if (!leadCode) return "Enter a valid lead ID such as LD-000001.";
  if (!email) return "Enter the email used on the complaint.";
  return { code, email, leadCode };
}

export function readPublicComplaintReply(body: Record<string, unknown>) {
  const lookup = readPublicComplaintLookup(body);
  if (typeof lookup === "string") return lookup;
  const note = readText(body.note, 400);
  if (!note) return "Enter a reply.";
  return { ...lookup, note };
}

export function readComplaintReply(body: Record<string, unknown>) {
  const note = readText(body.note, 400);
  if (!note) return "Enter a reply.";
  return { note };
}

export function readComplaintUpdate(body: Record<string, unknown>) {
  const status = typeof body.status === "string" && statuses.has(body.status) ? body.status : undefined;
  const assignee = typeof body.assignee === "string" ? readText(body.assignee, 100) : undefined;
  const resolutionNote =
    typeof body.resolutionNote === "string" ? (readText(body.resolutionNote, 2000) ?? "") : undefined;
  const note = typeof body.note === "string" ? (readText(body.note, 400) ?? "") : undefined;
  if (body.status !== undefined && !status) return "Choose a valid complaint status.";
  if (body.assignee !== undefined && !assignee) return "Enter the assignee name.";
  if (body.resolutionNote !== undefined && typeof body.resolutionNote === "string" && body.resolutionNote.trim() && resolutionNote === "") {
    return "Enter a shorter resolution note.";
  }
  if (body.note !== undefined && typeof body.note === "string" && body.note.trim() && !note) {
    return "Enter a shorter internal note.";
  }
  if (status === undefined && assignee === undefined && resolutionNote === undefined && note === undefined) {
    return "Choose a complaint update.";
  }
  return {
    ...(status ? { status } : {}),
    ...(assignee ? { assignee } : {}),
    ...(resolutionNote !== undefined ? { resolutionNote } : {}),
    ...(note !== undefined ? { note } : {}),
  };
}
