import type { DemoRecord } from "../workspace/mock-data";

export type QuotationLine = {
  name: string;
  description: string;
  hsn: string;
  quantity: string;
  unit: string;
  rate: string;
  gst: string;
  discount: string;
  amount: string;
};

export type QuotationDocument = {
  code: string;
  date: string;
  expiry: string;
  documentType: string;
  currency: string;
  subject: string;
  customerName: string;
  customerEmail: string;
  billingAddress: string;
  shippingAddress: string;
  contactPerson: string;
  contactMobile: string;
  gstin: string;
  placeOfSupply: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyGstin: string;
  items: QuotationLine[];
  subtotal: string;
  tax: string;
  total: string;
  amountWords: string;
  notes: string;
  terms: string[];
  bankName: string;
  banker: string;
  accountNumber: string;
  ifsc: string;
  pan: string;
  signatoryName: string;
  signatoryTitle: string;
  signatureStampId: string;
  signatureStampLabel: string;
};

function sectionValue(record: DemoRecord, section: string, label: string): string {
  return (
    record.invoiceDetails?.find((item) => item.section === section)?.fields.find((field) => field.label === label)
      ?.value ?? ""
  );
}

function itemValue(record: DemoRecord, index: number, label: string): string {
  return sectionValue(record, "Items", `Item ${index}: ${label}`);
}

function formatDisplayDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value || "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function quotationDocumentFromRecord(
  record: DemoRecord,
  fallbackCompany: { name: string; address?: string; phone?: string; email?: string; gstin?: string },
): QuotationDocument {
  const indexes = [
    ...new Set(
      (record.invoiceDetails?.find((item) => item.section === "Items")?.fields ?? [])
        .map((field) => /^Item (\d+): /.exec(field.label)?.[1])
        .filter((value): value is string => Boolean(value))
        .map((value) => Number(value)),
    ),
  ].sort((left, right) => left - right);
  const items = (indexes.length ? indexes : [1]).map((index) => ({
    name: itemValue(record, index, "Item name"),
    description: itemValue(record, index, "Description"),
    hsn: itemValue(record, index, "HSN code"),
    quantity: itemValue(record, index, "Quantity"),
    unit: itemValue(record, index, "Unit"),
    rate: itemValue(record, index, "Rate"),
    gst: itemValue(record, index, "GST %"),
    discount: itemValue(record, index, "Discount"),
    amount: itemValue(record, index, "Amount"),
  }));
  const terms = (record.invoiceDetails?.find((item) => item.section === "Terms and conditions")?.fields ?? [])
    .map((field) => field.value.trim())
    .filter(Boolean);
  return {
    code: record.id || "Draft",
    date: formatDisplayDate(record.quotation?.date ?? ""),
    expiry: formatDisplayDate(record.quotation?.expiry ?? ""),
    documentType: record.quotation?.documentType || "Domestic",
    currency: record.quotation?.currency || "INR",
    subject: record.detail === "Quotation" ? "" : record.detail,
    customerName: record.name,
    customerEmail: record.quotation?.email ?? sectionValue(record, "Customer details", "Customer email"),
    billingAddress: [
      sectionValue(record, "Customer details", "Billing address"),
      sectionValue(record, "Customer details", "Billing pincode"),
    ]
      .filter(Boolean)
      .join(", "),
    shippingAddress: [
      sectionValue(record, "Customer details", "Shipping address"),
      sectionValue(record, "Customer details", "Shipping pincode"),
    ]
      .filter(Boolean)
      .join(", "),
    contactPerson: sectionValue(record, "Customer details", "Contact person"),
    contactMobile: sectionValue(record, "Customer details", "Contact mobile"),
    gstin: sectionValue(record, "Customer details", "Customer GSTIN"),
    placeOfSupply: sectionValue(record, "Customer details", "Place of supply (state)"),
    companyName: sectionValue(record, "Company information", "Company name") || fallbackCompany.name,
    companyAddress: sectionValue(record, "Company information", "Company address") || fallbackCompany.address || "",
    companyPhone: sectionValue(record, "Company information", "Phone") || fallbackCompany.phone || "",
    companyEmail: sectionValue(record, "Company information", "Email") || fallbackCompany.email || "",
    companyGstin: sectionValue(record, "Company information", "Company GSTIN") || fallbackCompany.gstin || "",
    items: items.filter((item) => item.name || item.description || item.amount),
    subtotal: sectionValue(record, "Amount summary", "Subtotal"),
    tax: [
      sectionValue(record, "Amount summary", "CGST") && `CGST ${sectionValue(record, "Amount summary", "CGST")}`,
      sectionValue(record, "Amount summary", "SGST") && `SGST ${sectionValue(record, "Amount summary", "SGST")}`,
      sectionValue(record, "Amount summary", "IGST") && `IGST ${sectionValue(record, "Amount summary", "IGST")}`,
    ]
      .filter(Boolean)
      .join(" · "),
    total: record.quotation?.total || sectionValue(record, "Amount summary", "Grand total"),
    amountWords: sectionValue(record, "Amount summary", "Amount in words"),
    notes: sectionValue(record, "Notes", "Notes"),
    terms,
    bankName: sectionValue(record, "Bank details", "Bank account name"),
    banker: sectionValue(record, "Bank details", "Banker"),
    accountNumber: sectionValue(record, "Bank details", "Bank account number"),
    ifsc: sectionValue(record, "Bank details", "IFSC"),
    pan: sectionValue(record, "Bank details", "PAN"),
    signatoryName: sectionValue(record, "Authorized signatory", "Signatory name"),
    signatoryTitle: sectionValue(record, "Authorized signatory", "Signatory title"),
    signatureStampId: sectionValue(record, "Authorized signatory", "Signature stamp id"),
    signatureStampLabel: sectionValue(record, "Authorized signatory", "Signature stamp"),
  };
}

export function quotationPdfFilename(document: QuotationDocument): string {
  const safe = document.code.replace(/[^\w.-]+/g, "-");
  return `${safe || "quotation"}.pdf`;
}
