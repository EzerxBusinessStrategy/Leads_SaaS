import type { QuotationDocument } from "./quotation-document";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 42;

type Page = { commands: string[] };

export type QuotationStampImage = {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
};

function ascii(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function escapePdf(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrap(text: string, width: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function money(currency: string, value: string): string {
  return value ? `${currency} ${value}` : "—";
}

class PdfWriter {
  private pages: Page[] = [{ commands: [] }];
  private y = PAGE_HEIGHT - MARGIN;
  private stamp: QuotationStampImage | null = null;

  private page(): Page {
    return this.pages[this.pages.length - 1]!;
  }

  ensure(height: number) {
    if (this.y - height < MARGIN + 28) {
      this.pages.push({ commands: [] });
      this.y = PAGE_HEIGHT - MARGIN;
    }
  }

  text(value: string, x: number, size: number, bold = false) {
    this.textAt(value, x, this.y, size, bold);
  }

  textAt(value: string, x: number, y: number, size: number, bold = false) {
    this.page().commands.push(
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdf(value)}) Tj ET`,
    );
  }

  line(x1: number, y1: number, x2: number, y2: number) {
    this.page().commands.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  rect(x: number, y: number, width: number, height: number) {
    this.page().commands.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`);
  }

  fillRect(x: number, y: number, width: number, height: number, gray: number) {
    this.page().commands.push(`${gray.toFixed(3)} g ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f 0 g`);
  }

  ink(gray: number) {
    this.page().commands.push(`${gray.toFixed(3)} g`);
  }

  move(amount: number) {
    this.y -= amount;
  }

  paragraph(value: string, x: number, widthChars: number, size = 10, bold = false) {
    for (const line of wrap(value || "—", widthChars)) {
      this.ensure(size + 4);
      this.text(line, x, size, bold);
      this.move(size + 4);
    }
  }

  get cursor() {
    return this.y;
  }

  setCursor(value: number) {
    this.y = value;
  }

  drawStamp(stamp: QuotationStampImage) {
    this.stamp = stamp;
    const maxWidth = 140;
    const maxHeight = 56;
    const scale = Math.min(maxWidth / Math.max(stamp.width, 1), maxHeight / Math.max(stamp.height, 1), 1);
    const drawWidth = Math.max(1, stamp.width * scale);
    const drawHeight = Math.max(1, stamp.height * scale);
    this.ensure(drawHeight + 8);
    const y = this.y - drawHeight;
    this.page().commands.push(
      `q ${drawWidth.toFixed(2)} 0 0 ${drawHeight.toFixed(2)} ${MARGIN.toFixed(2)} ${y.toFixed(2)} cm /Im1 Do Q`,
    );
    this.y = y - 8;
  }

  build(): Uint8Array {
    const objects: Uint8Array[] = [];
    const offsets: number[] = [0];
    const add = (body: string | Uint8Array) => {
      offsets.push(0);
      objects.push(typeof body === "string" ? ascii(body) : body);
    };
    add("<< /Type /Catalog /Pages 2 0 R >>");
    add("");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
    let imageId = 0;
    if (this.stamp) {
      const header = ascii(
        `<< /Type /XObject /Subtype /Image /Width ${this.stamp.width} /Height ${this.stamp.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${this.stamp.jpegBytes.byteLength} >>\nstream\n`,
      );
      add(concatBytes([header, this.stamp.jpegBytes, ascii("\nendstream")]));
      imageId = objects.length;
    }
    const resources = imageId
      ? `<< /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 ${imageId} 0 R >> >>`
      : "<< /Font << /F1 3 0 R /F2 4 0 R >> >>";
    const pageIds: number[] = [];
    for (const page of this.pages) {
      const stream = page.commands.join("\n");
      add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const contentId = objects.length;
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Contents ${contentId} 0 R /Resources ${resources} >>`,
      );
      pageIds.push(objects.length);
    }
    objects[1] = ascii(`<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`);
    const chunks: Uint8Array[] = [ascii("%PDF-1.4\n")];
    let position = chunks[0]!.byteLength;
    objects.forEach((body, index) => {
      offsets[index + 1] = position;
      const objectBytes = concatBytes([ascii(`${index + 1} 0 obj\n`), body, ascii("\nendobj\n")]);
      chunks.push(objectBytes);
      position += objectBytes.byteLength;
    });
    const xref = position;
    let table = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let index = 1; index <= objects.length; index += 1) {
      table += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
    }
    table += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    chunks.push(ascii(table));
    return concatBytes(chunks);
  }
}

function columnLines(values: string[], widthChars: number): string[] {
  return values.flatMap((value) => wrap(value, widthChars));
}

export function buildQuotationPdf(document: QuotationDocument, stamp?: QuotationStampImage): Uint8Array {
  const pdf = new PdfWriter();
  pdf.fillRect(0, PAGE_HEIGHT - 86, PAGE_WIDTH, 86, 0.145);
  pdf.ink(1);
  pdf.textAt(document.companyName || "Company", MARGIN, PAGE_HEIGHT - 36, 16, true);
  pdf.textAt("QUOTATION", PAGE_WIDTH - MARGIN - 108, PAGE_HEIGHT - 36, 18, true);
  const companyContact = [document.companyPhone, document.companyEmail, document.companyGstin && `GSTIN ${document.companyGstin}`]
    .filter(Boolean)
    .join("  ·  ");
  if (document.companyAddress) pdf.textAt(document.companyAddress.slice(0, 78), MARGIN, PAGE_HEIGHT - 54, 8);
  if (companyContact) pdf.textAt(companyContact.slice(0, 86), MARGIN, PAGE_HEIGHT - 68, 8);
  pdf.textAt(document.code || "—", PAGE_WIDTH - MARGIN - 108, PAGE_HEIGHT - 56, 10, true);
  pdf.ink(0);
  pdf.setCursor(PAGE_HEIGHT - 108);

  pdf.paragraph(document.subject || "Commercial quotation", MARGIN, 78, 11, true);
  pdf.move(4);
  const meta: Array<[string, string]> = [
    ["Quotation no.", document.code],
    ["Date", document.date],
    ["Valid until", document.expiry],
    ["Document type", document.documentType],
    ["Currency", document.currency],
    ["Place of supply", document.placeOfSupply],
  ];
  for (const [label, value] of meta) {
    pdf.paragraph(`${label}: ${value || "—"}`, MARGIN, 86, 10);
  }

  pdf.move(8);
  const partyTop = pdf.cursor;
  pdf.textAt("Bill to", MARGIN, partyTop, 11, true);
  pdf.textAt("Ship to", 320, partyTop, 11, true);
  pdf.setCursor(partyTop - 16);
  const billLines = columnLines(
    [
      document.customerName,
      document.billingAddress,
      document.customerEmail,
      document.contactPerson,
      document.contactMobile,
      document.gstin ? `GSTIN ${document.gstin}` : "",
    ].filter(Boolean),
    38,
  );
  const shipLines = columnLines([document.shippingAddress || document.billingAddress || "—"].filter(Boolean), 34);
  const partyLines = Math.max(billLines.length, shipLines.length, 1);
  for (let index = 0; index < partyLines; index += 1) {
    pdf.ensure(14);
    if (billLines[index]) pdf.text(billLines[index]!, MARGIN, 9, index === 0);
    if (shipLines[index]) pdf.text(shipLines[index]!, 320, 9);
    pdf.move(13);
  }

  pdf.move(10);
  pdf.paragraph("Items", MARGIN, 20, 11, true);
  const tableWidth = PAGE_WIDTH - MARGIN * 2;
  const headerBottom = pdf.cursor - 4;
  pdf.fillRect(MARGIN, headerBottom - 16, tableWidth, 18, 0.93);
  pdf.rect(MARGIN, headerBottom - 16, tableWidth, 18);
  pdf.textAt("Item", MARGIN + 6, headerBottom - 11, 8, true);
  pdf.textAt("HSN", 248, headerBottom - 11, 8, true);
  pdf.textAt("Qty", 300, headerBottom - 11, 8, true);
  pdf.textAt("Rate", 348, headerBottom - 11, 8, true);
  pdf.textAt("GST", 412, headerBottom - 11, 8, true);
  pdf.textAt("Amount", 468, headerBottom - 11, 8, true);
  pdf.setCursor(headerBottom - 28);
  const rows = document.items.length
    ? document.items
    : [{ name: "No items entered", description: "", hsn: "", quantity: "", unit: "", rate: "", gst: "", discount: "", amount: "" }];
  for (const item of rows) {
    pdf.ensure(28);
    const rowY = pdf.cursor;
    const nameLines = wrap(item.name || "Item", 28);
    pdf.textAt(nameLines[0] || "Item", MARGIN + 6, rowY, 9, true);
    if (item.hsn) pdf.textAt(item.hsn, 248, rowY, 8);
    pdf.textAt([item.quantity, item.unit].filter(Boolean).join(" ") || "—", 300, rowY, 8);
    pdf.textAt(item.rate || "—", 348, rowY, 8);
    if (item.gst) pdf.textAt(item.gst, 412, rowY, 8);
    pdf.textAt(item.amount || "—", 468, rowY, 8);
    pdf.setCursor(rowY - 12);
    for (const extra of nameLines.slice(1)) {
      pdf.ensure(12);
      pdf.text(extra, MARGIN + 6, 8, true);
      pdf.move(11);
    }
    if (item.description) pdf.paragraph(item.description, MARGIN + 6, 34, 8);
    pdf.line(MARGIN, pdf.cursor, PAGE_WIDTH - MARGIN, pdf.cursor);
    pdf.move(12);
  }

  pdf.move(8);
  pdf.paragraph(`Subtotal: ${money(document.currency, document.subtotal)}`, 330, 36, 10);
  if (document.tax) pdf.paragraph(`Tax: ${document.tax}`, 330, 36, 10);
  pdf.paragraph(`Grand total: ${money(document.currency, document.total)}`, 330, 36, 12, true);
  if (document.amountWords) pdf.paragraph(`Amount in words: ${document.amountWords}`, MARGIN, 86, 9);

  if (document.notes) {
    pdf.move(8);
    pdf.paragraph("Notes", MARGIN, 20, 11, true);
    pdf.paragraph(document.notes, MARGIN, 86, 10);
  }
  if (document.terms.length) {
    pdf.move(8);
    pdf.paragraph("Terms and conditions", MARGIN, 40, 11, true);
    document.terms.forEach((term, index) => pdf.paragraph(`${index + 1}. ${term}`, MARGIN, 86, 10));
  }
  if (document.bankName || document.accountNumber || document.ifsc) {
    pdf.move(8);
    pdf.paragraph("Bank details", MARGIN, 30, 11, true);
    if (document.bankName) pdf.paragraph(`Account name: ${document.bankName}`, MARGIN, 78, 10);
    if (document.banker) pdf.paragraph(`Bank: ${document.banker}`, MARGIN, 78, 10);
    if (document.accountNumber) pdf.paragraph(`Account number: ${document.accountNumber}`, MARGIN, 78, 10);
    if (document.ifsc) pdf.paragraph(`IFSC: ${document.ifsc}`, MARGIN, 78, 10);
    if (document.pan) pdf.paragraph(`PAN: ${document.pan}`, MARGIN, 78, 10);
  }
  pdf.move(18);
  pdf.line(MARGIN, pdf.cursor, 220, pdf.cursor);
  pdf.move(14);
  pdf.paragraph("Authorized signatory", MARGIN, 40, 11, true);
  if (stamp) pdf.drawStamp(stamp);
  pdf.paragraph(document.signatoryName || document.companyName, MARGIN, 60, 10, true);
  if (document.signatoryTitle) pdf.paragraph(document.signatoryTitle, MARGIN, 60, 9);
  pdf.move(10);
  pdf.paragraph(`This quotation is valid until ${document.expiry || "the stated expiry date"}.`, MARGIN, 86, 8);
  return pdf.build();
}

function pdfBlobPart(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function quotationPdfBlob(bytes: Uint8Array): Blob {
  return new Blob([pdfBlobPart(bytes)], { type: "application/pdf" });
}

export function downloadQuotationPdf(bytes: Uint8Array, filename: string) {
  const blob = quotationPdfBlob(bytes);
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
