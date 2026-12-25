import { readText } from "./tenant-input.js";

const categories = new Set(["Billing", "Onboarding", "Access", "Technical", "Other"]);
const priorities = new Set(["low", "normal", "high"]);
const ticketCodePattern = /^TKT-\d{6}$/;

export const isSupportTicketCode = (value: string) => ticketCodePattern.test(value);

export function readSupportCreate(body: Record<string, unknown>) {
  const subject = readText(body.subject, 160);
  const description = readText(body.description, 2000);
  const category = typeof body.category === "string" && categories.has(body.category) ? body.category : null;
  const priority = typeof body.priority === "string" && priorities.has(body.priority) ? body.priority : "normal";
  if (!subject) return "Enter a ticket subject.";
  if (!description) return "Describe the request.";
  if (!category) return "Select a ticket category.";
  return { subject, description, category, priority };
}

export function readSupportReply(body: Record<string, unknown>) {
  const note = readText(body.note, 400);
  if (!note) return "Enter a reply.";
  return { note };
}
