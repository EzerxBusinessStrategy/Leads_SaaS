"use client";

import { useMemo, useState } from "react";
import { AnalysisReport } from "../workspace/AnalysisReport";
import { CustomerReport } from "../workspace/CustomerReport";
import { GeographicReport } from "../workspace/GeographicReport";
import { PaymentReport } from "../workspace/PaymentReport";
import type { DemoRecord } from "../workspace/mock-data";
import { isReportSection, type ReportSection } from "./reports-api";
import {
  invoiceReportRecord,
  leadReportRecord,
  paymentReportRecord,
  proformaReportRecord,
  quotationReportRecord,
} from "./reports-model";
import type { ReportRecord } from "./reports-money";
import { useTenantReport } from "./useTenantReport";
import "../workspace/analysis-report.css";

const sectionByPath: Record<string, ReportSection> = {
  "/reports/leads": "leads",
  "/reports/sales": "sales",
  "/reports/payments": "payments",
  "/reports/customers": "customers",
  "/reports/geography": "geography",
};

export function TenantReportPage({
  path,
  currency,
  onExport,
  onOpen,
}: {
  path: string;
  currency: string;
  onExport: (records: DemoRecord[]) => void;
  onOpen: (record: DemoRecord) => void;
}) {
  const section = sectionByPath[path];
  const [refreshKey, setRefreshKey] = useState(0);
  const { report, loading, error } = useTenantReport(section && isReportSection(section) ? section : "leads", refreshKey);
  const leadRecords = useMemo(() => (report?.leads ?? []).map((lead) => leadReportRecord(lead)), [report]);
  const salesRecords = useMemo(
    () => [
      ...(report?.quotations ?? []).map((item) => quotationReportRecord(item)),
      ...(report?.proformas ?? []).map((item) => proformaReportRecord(item)),
      ...(report?.taxInvoices ?? []).map((item) => invoiceReportRecord(item)),
    ],
    [report],
  );
  const paymentRecords = useMemo(() => (report?.payments ?? []).map((item) => paymentReportRecord(item)), [report]);
  const invoiceRecords = useMemo(() => (report?.taxInvoices ?? []).map((item) => invoiceReportRecord(item)), [report]);

  if (!section) return null;

  const openById = (records: ReportRecord[], code: string) => {
    const record = records.find((item) => item.id === code);
    if (record) onOpen(record);
  };

  return (
    <div className="analysis-report-shell">
      <div className="analysis-livebar">
        <p>
          {loading ? "Loading live report data…" : error ? error : report ? `Live data · ${new Date(report.generatedAt).toLocaleString()}` : ""}
        </p>
        <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
          Refresh
        </button>
      </div>
      {error && !report && (
        <p className="analysis-empty" role="alert">
          {error}{" "}
          <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>
            Retry
          </button>
        </p>
      )}
      {report && section === "leads" && (
        <AnalysisReport
          type="leads"
          records={leadRecords}
          currency={report.currency || currency}
          generatedAt={report.generatedAt}
          unavailable={report.availability.leads ? undefined : "The leads module is not available, so this report has no lead records."}
          onExport={onExport}
          onOpen={onOpen}
        />
      )}
      {report && section === "sales" && (
        <AnalysisReport
          type="sales"
          records={salesRecords}
          currency={report.currency || currency}
          generatedAt={report.generatedAt}
          truncated={report.truncated.quotations || report.truncated.proformas || report.truncated.taxInvoices}
          unavailable={
            report.availability.salesDocuments
              ? undefined
              : "The sales documents module is not available, so quotations, proforma invoices and tax invoices cannot be shown."
          }
          onExport={onExport}
          onOpen={onOpen}
        />
      )}
      {report && section === "payments" && (
        <PaymentReport
          report={report}
          onExport={() => onExport(paymentRecords)}
          onOpenPayment={(code) => openById(paymentRecords, code)}
          onOpenInvoice={(code) => openById(invoiceRecords, code)}
        />
      )}
      {report && section === "customers" && (
        <CustomerReport
          report={report}
          onExport={() =>
            onExport([
              ...leadRecords.filter((record) => record.status === "Converted"),
              ...invoiceRecords.filter((record) => record.status === "Issued"),
            ])
          }
          onOpenLead={(code) => openById(leadRecords, code)}
        />
      )}
      {report && section === "geography" && (
        <GeographicReport
          records={leadRecords}
          invoices={report.taxInvoices}
          currency={report.currency || currency}
          generatedAt={report.generatedAt}
          salesAvailable={report.availability.salesDocuments}
          onExport={onExport}
          onOpen={onOpen}
        />
      )}
      {loading && !report && <p className="analysis-empty">Loading live report data…</p>}
    </div>
  );
}
