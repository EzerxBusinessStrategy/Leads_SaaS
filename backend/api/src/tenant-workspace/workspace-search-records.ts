import { asRecord, parseJson, str } from "./tenant-records.js";
import type { SearchHit, SearchKind } from "./workspace-search-rank.js";

function rowsFrom(value: unknown): Record<string, unknown>[] {
  const parsed = parseJson(value);
  if (Array.isArray(parsed)) {
    return parsed.map(asRecord).filter((row): row is Record<string, unknown> => row !== null);
  }
  const page = asRecord(parsed);
  const items = page?.items;
  if (!Array.isArray(items)) return [];
  return items.map(asRecord).filter((row): row is Record<string, unknown> => row !== null);
}

function text(row: Record<string, unknown>, ...keys: string[]) {
  return keys
    .map((key) => str(row, key) ?? "")
    .filter(Boolean)
    .join(" · ");
}

function hit(
  kind: SearchKind,
  href: string,
  code: string,
  title: string,
  subtitle: string,
): Omit<SearchHit, "score"> | null {
  if (!code || !title) return null;
  return { kind, href, code, title, subtitle };
}

export function leadHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    if (row.deleted === true) return [];
    const code = str(row, "code");
    const name = [str(row, "firstName"), str(row, "lastName")].filter(Boolean).join(" ");
    const title = name || str(row, "organization") || code;
    if (!code || !title) return [];
    const result = hit("lead", "/leads", code, title, text(row, "organization", "email", "phone", "status"));
    return result ? [result] : [];
  });
}

export function paymentHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "name") || code;
    if (!code || !title) return [];
    const result = hit("payment", "/finance/payments", code, title, text(row, "detail", "status", "leadCode", "taxInvoiceCode"));
    return result ? [result] : [];
  });
}

export function quotationHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || str(row, "subject") || code;
    if (!code || !title) return [];
    const result = hit(
      "quotation",
      "/sales-documents/quotations",
      code,
      title,
      text(row, "subject", "status", "leadCode", "customerEmail"),
    );
    return result ? [result] : [];
  });
}

export function proformaHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || str(row, "subject") || code;
    if (!code || !title) return [];
    const result = hit(
      "proforma",
      "/sales-documents/proforma-invoices",
      code,
      title,
      text(row, "subject", "status", "leadCode", "quotationCode"),
    );
    return result ? [result] : [];
  });
}

export function outreachHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "recipientName") || str(row, "subject") || code;
    if (!code || !title) return [];
    const result = hit(
      "outreach",
      "/sales-documents/introductions",
      code,
      title,
      text(row, "organization", "email", "subject", "status", "leadCode"),
    );
    return result ? [result] : [];
  });
}

export function taxInvoiceHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || code;
    if (!code || !title) return [];
    const result = hit(
      "tax-invoice",
      "/sales-documents/tax-invoices",
      code,
      title,
      text(row, "status", "leadCode", "paymentStatus"),
    );
    return result ? [result] : [];
  });
}

export function eInvoiceHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || code;
    if (!code || !title) return [];
    const result = hit("e-invoice", "/operations/e-invoice", code, title, text(row, "invoiceCode", "status", "irn"));
    return result ? [result] : [];
  });
}

export function eWaybillHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || code;
    if (!code || !title) return [];
    const result = hit(
      "e-waybill",
      "/operations/e-waybill",
      code,
      title,
      text(row, "ewbNumber", "invoiceCode", "status"),
    );
    return result ? [result] : [];
  });
}

export function challanHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || code;
    if (!code || !title) return [];
    const invoice = asRecord(row.taxInvoice);
    const result = hit(
      "challan",
      "/operations/delivery-challans",
      code,
      title,
      [str(row, "status"), invoice ? str(invoice, "code") : str(row, "invoiceCode"), str(row, "trackingNumber")]
        .filter(Boolean)
        .join(" · "),
    );
    return result ? [result] : [];
  });
}

export function orderHits(value: unknown): Array<Omit<SearchHit, "score">> {
  return rowsFrom(value).flatMap((row) => {
    const code = str(row, "code");
    const title = str(row, "customerName") || code;
    if (!code || !title) return [];
    const result = hit(
      "order",
      "/operations/order-tracking",
      code,
      title,
      text(row, "invoiceCode", "quotationCode", "status", "assignedTo"),
    );
    return result ? [result] : [];
  });
}
