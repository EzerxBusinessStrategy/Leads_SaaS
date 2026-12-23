import type { DemoRecord } from "../workspace/mock-data";
import { formatMinorUnits, parseMinorUnits } from "../tax-invoices/tax-invoice-records";

export type ReportRecord = DemoRecord & { amountText?: string };

export function amountMinor(value: string | null | undefined): bigint {
  if (!value) return 0n;
  const parsed = parseMinorUnits(value);
  if (parsed !== null) return parsed;
  const match = /^(\d{1,12})(?:\.(\d+))?$/.exec(value.replace(/[\s,]/g, ""));
  if (!match) return 0n;
  const fraction = `${match[2] ?? ""}00`.slice(0, 2);
  return BigInt(match[1]!) * 100n + BigInt(fraction);
}

export function recordAmountMinor(record: ReportRecord): bigint {
  if (record.amountText) return amountMinor(record.amountText);
  if (record.quotation?.total) return amountMinor(record.quotation.total);
  const grand = record.invoiceDetails
    ?.find((section) => section.section === "Amount summary")
    ?.fields.find((field) => field.label === "Grand total")?.value;
  if (grand) return amountMinor(grand);
  if (!Number.isFinite(record.amount)) return 0n;
  return amountMinor(record.amount.toFixed(2));
}

export function sumMinor(records: ReportRecord[]): bigint {
  return records.reduce((total, record) => total + recordAmountMinor(record), 0n);
}

export function formatMinorMoney(amount: bigint, currency: string): string {
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const decimal = `${negative ? "-" : ""}${formatMinorUnits(absolute)}`;
  const locale = currency === "INR" ? "en-IN" : "en";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(decimal));
}

export function minorToChartValue(amount: bigint): number {
  return Number(amount) / 100;
}
