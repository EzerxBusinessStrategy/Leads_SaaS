import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const moneyAmount = /^\d{1,12}(\.\d{1,2})?$/;
const moneyLabels = new Set([
  "Subtotal",
  "Grand total",
  "CGST",
  "SGST",
  "IGST",
  "Tax",
  "Tax amount",
  "Discount",
  "Deduction amount",
  "Original invoice total",
  "Paid",
  "Outstanding",
]);

/** Formats a stored invoice date for list and detail views. */
export function displayInvoiceDate(value: string) {
  if (!value) return "Not available";
  if (!isoDate.test(value)) return value;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Formats a stored timestamp for invoice activity. */
export function displayInvoiceDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Formats invoice detail fields without changing the stored API values. */
export function displayInvoiceDetailValue(section: string, label: string, value: string, currency: string) {
  if (!value) return "Not available";
  if (isoDate.test(value)) return displayInvoiceDate(value);
  if ((section === "Amount summary" || moneyLabels.has(label)) && moneyAmount.test(value)) {
    return formatInvoiceMoney(value, currency);
  }
  return value;
}
