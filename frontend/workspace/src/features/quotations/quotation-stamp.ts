import { compactPngPreview, stampFromDetails, type SignatureStampRef } from "../admin/signature-stamp";
import type { DemoRecord } from "../workspace/mock-data";
import type { QuotationStampImage } from "./quotation-pdf";

export async function quotationStampImage(
  record: DemoRecord,
  stamps: SignatureStampRef[],
): Promise<QuotationStampImage | undefined> {
  const stamp = stampFromDetails(record.invoiceDetails, stamps);
  if (!stamp) return undefined;
  return pngPreviewToJpeg(stamp.preview);
}

export async function pngPreviewToJpeg(preview: string): Promise<QuotationStampImage | undefined> {
  const source = compactPngPreview(preview);
  if (!source.startsWith("data:image/png;base64,")) return undefined;
  const image = await loadImage(source);
  if (!image) return undefined;
  const max = 420;
  const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight, 1));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) return undefined;
  return { jpegBytes: new Uint8Array(await blob.arrayBuffer()), width, height };
}

function loadImage(source: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}
