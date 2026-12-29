"use client";

import { createPortal } from "react-dom";
import { compactPngPreview, stampFromDetails, type SignatureStampRef } from "../admin/signature-stamp";
import type { DemoRecord } from "./mock-data";

function field(record: DemoRecord, section: string, label: string) {
  return record.invoiceDetails?.find((item) => item.section === section)?.fields.find((item) => item.label === label)?.value ?? "";
}

export function DocumentPrintout({ record, stamps }: { record: DemoRecord; stamps: SignatureStampRef[] }) {
  const stamp = stampFromDetails(record.invoiceDetails, stamps);
  const facts: Array<[string, string]> = [
    ["Document", record.kind],
    ["Number", record.id],
    ["Customer", record.name],
    ["Date", field(record, "Invoice header", "Invoice date") || field(record, "Quotation details", "Quotation date") || field(record, "Invoice header", "Dated")],
    ["Total", field(record, "Amount summary", "Grand total") || String(record.amount || "")],
  ];
  return createPortal(
    <article className="document-printout">
      <header>
        <strong>{field(record, "Company information", "Company name") || record.owner}</strong>
        <div>{field(record, "Company information", "Company address")}</div>
        <div>{field(record, "Company information", "Phone")}</div>
      </header>
      <h1>
        {record.kind} {record.id}
      </h1>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <footer>
        <div>
          <strong>{field(record, "Authorized signatory", "Signatory name") || "Authorized signatory"}</strong>
          <span>{field(record, "Authorized signatory", "Signatory title")}</span>
        </div>
        {stamp && <img src={compactPngPreview(stamp.preview)} alt={`${stamp.label} signature stamp`} />}
      </footer>
    </article>,
    document.body,
  );
}
