export type InvoiceTemplate = {
  businessName: string;
  logoDataUrl: string | null;
  headerText: string;
  footerText: string;
  address: string;
  taxId: string;
  paymentTerms: string;
  notes: string;
  accentColor: string;
  invoicePrefix: string;
};

export const defaultInvoiceTemplate: InvoiceTemplate = {
  businessName: "CRMS",
  logoDataUrl: null,
  headerText: "Platform subscription invoice",
  footerText: "This invoice covers the CRMS platform subscription for the named company.",
  address: "",
  taxId: "",
  paymentTerms: "Due on the renewal date.",
  notes: "",
  accentColor: "#1d4ed8",
  invoicePrefix: "INV-",
};

const colorPattern = /^#[0-9a-fA-F]{6}$/;
const prefixPattern = /^[A-Z]{2,8}-$/;
const logoPattern = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

export function readInvoiceTemplate(value: unknown): InvoiceTemplate | string {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "Enter the invoice template details.";
  }
  const body = value as Record<string, unknown>;
  const businessName = readText(body.businessName, 80);
  const headerText = readText(body.headerText, 200);
  const footerText = readText(body.footerText, 400);
  const address = readText(body.address, 240);
  const taxId = readText(body.taxId, 40);
  const paymentTerms = readText(body.paymentTerms, 240);
  const notes = readText(body.notes, 400);
  const accentColor = typeof body.accentColor === "string" ? body.accentColor.trim() : "";
  const invoicePrefix =
    typeof body.invoicePrefix === "string" ? body.invoicePrefix.trim().toUpperCase() : "";
  if (!businessName) return "Enter a business name of 80 characters or fewer.";
  if (headerText === null) return "Header text must be 200 characters or fewer.";
  if (footerText === null) return "Footer text must be 400 characters or fewer.";
  if (address === null) return "Address must be 240 characters or fewer.";
  if (taxId === null) return "Tax ID must be 40 characters or fewer.";
  if (paymentTerms === null) return "Payment terms must be 240 characters or fewer.";
  if (notes === null) return "Notes must be 400 characters or fewer.";
  if (!colorPattern.test(accentColor)) return "Enter an accent color as a 6-digit hex value.";
  if (!prefixPattern.test(invoicePrefix)) return "Invoice prefix must look like INV-.";
  const logo =
    body.logoDataUrl === undefined || body.logoDataUrl === null || body.logoDataUrl === ""
      ? null
      : typeof body.logoDataUrl === "string"
        ? body.logoDataUrl.trim()
        : undefined;
  if (logo === undefined) return "Upload a PNG, JPEG, or WebP logo.";
  if (logo !== null && (!logoPattern.test(logo) || logo.length > 240000)) {
    return "Upload a PNG, JPEG, or WebP logo smaller than 180 KB.";
  }
  return {
    businessName,
    logoDataUrl: logo,
    headerText: headerText ?? "",
    footerText: footerText ?? "",
    address: address ?? "",
    taxId: taxId ?? "",
    paymentTerms: paymentTerms ?? "",
    notes: notes ?? "",
    accentColor,
    invoicePrefix,
  };
}

export function parseInvoiceTemplate(value: unknown): InvoiceTemplate {
  const parsed = readInvoiceTemplate(value);
  return typeof parsed === "string" ? defaultInvoiceTemplate : parsed;
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readText(value: unknown, max: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > max ? null : text;
}
