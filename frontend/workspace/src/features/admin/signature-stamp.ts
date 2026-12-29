export type SignatureStampRef = {
  id: string;
  label: string;
  preview: string;
  isDefault: boolean;
};

export type SignatureDetailSection = {
  section: string;
  fields: Array<{ label: string; value: string }>;
};

const pngPreviewPrefix = "data:image/png;base64,";

/** Saved when the user explicitly chooses No signature. */
export const noSignatureStampId = "none";

/** PostgreSQL base64 encoding inserts newlines; browsers reject those data URLs. */
export function compactPngPreview(preview: string): string {
  if (!preview.startsWith(pngPreviewPrefix)) return preview;
  return pngPreviewPrefix + preview.slice(pngPreviewPrefix.length).replace(/\s+/g, "");
}

export function stampFromDetails(
  details: SignatureDetailSection[] | undefined,
  stamps: SignatureStampRef[],
): SignatureStampRef | null {
  const fields = details?.find((section) => section.section === "Authorized signatory")?.fields ?? [];
  const savedId = fields.find((field) => field.label === "Signature stamp id")?.value.trim() ?? "";
  const savedLabel = fields.find((field) => field.label === "Signature stamp")?.value.trim() ?? "";
  if (savedId === noSignatureStampId) return null;
  const byId = savedId ? stamps.find((stamp) => stamp.id === savedId) : undefined;
  if (byId) return byId;
  const byLabel = savedLabel && savedLabel !== "None" ? stamps.find((stamp) => stamp.label === savedLabel) : undefined;
  if (byLabel) return byLabel;
  if (savedId || (savedLabel && savedLabel !== "None")) return null;
  // Older documents stored "None" before stamp ids were saved. Use the default uploaded stamp.
  return stamps.find((stamp) => stamp.isDefault) ?? null;
}

export function stampIdFromDetails(
  details: SignatureDetailSection[] | undefined,
  stamps: SignatureStampRef[],
): string {
  return stampFromDetails(details, stamps)?.id ?? "";
}
