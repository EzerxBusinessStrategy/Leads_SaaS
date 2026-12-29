import type { SignatureStampRef } from "../admin/signature-stamp";
import type { DemoRecord } from "../workspace/mock-data";
import { quotationDocumentFromRecord, quotationPdfFilename } from "./quotation-document";
import { buildQuotationPdf, downloadQuotationPdf, quotationPdfBlob } from "./quotation-pdf";
import { quotationStampImage } from "./quotation-stamp";

export type QuotationCompanyFallback = {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
};

export function quotationCustomerEmail(record: DemoRecord): string {
  return (record.quotation?.email ?? "").trim();
}

/** Builds the industry quotation PDF, downloads it, and opens the customer mail app. */
export async function deliverQuotationPdf(
  record: DemoRecord,
  company: QuotationCompanyFallback,
  stamps: SignatureStampRef[] = [],
) {
  const email = quotationCustomerEmail(record);
  if (!email) throw new Error("Enter the customer email before sending this quotation.");
  const document = quotationDocumentFromRecord(record, company);
  const stamp = await quotationStampImage(record, stamps);
  const bytes = buildQuotationPdf(document, stamp);
  const filename = quotationPdfFilename(document);
  const file = new File([quotationPdfBlob(bytes)], filename, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `Quotation ${document.code}`,
        text: `Please find quotation ${document.code} for ${document.customerName}.`,
      });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
    }
  }
  downloadQuotationPdf(bytes, filename);
  const subject = encodeURIComponent(`Quotation ${document.code}${document.subject ? ` · ${document.subject}` : ""}`);
  const body = encodeURIComponent(
    `Dear ${document.customerName},\n\nPlease find attached quotation ${document.code}, valid until ${document.expiry}.\n\nRegards,\n${document.companyName}`,
  );
  window.location.href = `mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}`;
}
