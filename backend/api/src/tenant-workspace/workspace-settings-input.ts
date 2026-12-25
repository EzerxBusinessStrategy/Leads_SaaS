import { readText } from "./tenant-input.js";

const currencies = new Set(["INR", "USD", "EUR", "GBP", "AED", "CAD", "AUD", "SGD"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function readWorkspaceSettings(body: Record<string, unknown>) {
  const organizationName = readText(body.organizationName, 160);
  const displayName = readText(body.displayName ?? body.organizationName, 120);
  const organizationEmail = readText(body.organizationEmail ?? "", 254);
  const organizationRegion = readText(body.organizationRegion ?? "India", 80);
  const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "INR";
  if (!organizationName) return "Enter a company name.";
  if (organizationEmail && !emailPattern.test(organizationEmail)) return "Enter a valid business email.";
  if (!organizationRegion) return "Enter a primary region.";
  if (!currencies.has(currency)) return "Choose a supported currency.";
  return {
    organizationName,
    displayName: displayName || organizationName,
    organizationEmail,
    organizationRegion,
    currency,
  };
}
