export const reportSections = ["leads", "sales", "payments", "customers", "geography"] as const;

export type ReportSection = (typeof reportSections)[number];

export function readReportSection(value: unknown): ReportSection | string {
  if (typeof value !== "string") return "Choose a valid report.";
  const section = reportSections.find((item) => item === value);
  return section ?? "Choose a valid report.";
}
