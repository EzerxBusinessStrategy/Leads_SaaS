import {
  defaultWorkspaceAppearance,
  parseWorkspaceAppearance,
  templateKeys,
  type WorkspaceAppearance,
  type WorkspaceTemplateKey,
} from "./appearance-input.js";

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(row: Record<string, unknown>, key: string): string | null {
  return typeof row[key] === "string" ? row[key] : null;
}

export type AppearanceAssetFlags = { logo: boolean; favicon: boolean; background: boolean };

export function parseAppearancePayload(value: unknown, displayName: string) {
  const row = asRecord(value);
  if (!row) return null;
  const flags = asRecord(row.assets) ?? {};
  const assets: AppearanceAssetFlags = {
    logo: flags.logo === true,
    favicon: flags.favicon === true,
    background: flags.background === true,
  };
  const appearance = parseWorkspaceAppearance(row.appearance ?? defaultWorkspaceAppearance(displayName), displayName);
  return {
    appearance: {
      ...appearance,
      logoAssetId: assets.logo ? "logo" : null,
      faviconAssetId: assets.favicon ? "favicon" : null,
      backgroundAssetId: assets.background ? "background" : null,
    } satisfies WorkspaceAppearance,
    assets,
    version: typeof row.version === "number" ? row.version : 0,
    updatedAt: text(row, "updatedAt"),
  };
}

export function parseAppearanceAsset(value: unknown) {
  const row = asRecord(value);
  if (!row) return null;
  const kind = text(row, "kind");
  const contentType = text(row, "contentType");
  const dataBase64 = text(row, "dataBase64")?.replace(/\s+/g, "") ?? "";
  if (!kind || !contentType || !dataBase64) return null;
  return {
    kind,
    contentType,
    dataUrl: `data:${contentType};base64,${dataBase64}`,
  };
}

export function parseLeadPipeline(value: unknown) {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.stages)) return null;
  const stages = row.stages.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  if (stages.length < 2) return null;
  return {
    stages,
    version: typeof row.version === "number" ? row.version : 0,
    updatedAt: text(row, "updatedAt"),
  };
}

export function parseWorkspaceTemplates(value: unknown) {
  const row = asRecord(value);
  if (!row || !Array.isArray(row.templates)) return null;
  const templates: Array<{ key: WorkspaceTemplateKey; title: string; body: string; updatedAt: string | null }> = [];
  for (const item of row.templates) {
    const entry = asRecord(item);
    if (!entry) return null;
    const key = text(entry, "key");
    const title = text(entry, "title");
    const body = text(entry, "body");
    if (!key || !templateKeys.includes(key as WorkspaceTemplateKey) || !title || !body) return null;
    templates.push({
      key: key as WorkspaceTemplateKey,
      title,
      body,
      updatedAt: text(entry, "updatedAt"),
    });
  }
  return templates.length === templateKeys.length ? templates : null;
}

export const defaultLeadPipeline = [
  "Pending",
  "Contacted",
  "Qualified",
  "Demonstration",
  "Negotiation",
  "Quotation",
  "Converted",
] as const;

export const defaultWorkspaceTemplates = [
  {
    key: "quotation" as const,
    title: "Quotation template",
    body: "Thank you for considering {{company}}. This quotation lists the agreed items, quantities, and amounts. Please review the validity date and reply to confirm.",
    updatedAt: null,
  },
  {
    key: "sales_outreach" as const,
    title: "Sales outreach",
    body: "Hello {{lead}}, this is {{company}}. We can help with {{purpose}}. Reply to this message if you would like a quotation or a follow-up call.",
    updatedAt: null,
  },
  {
    key: "payment_receipt" as const,
    title: "Payment receipt",
    body: "{{company}} received {{amount}} against {{reference}}. Keep this receipt for your records. Contact {{email}} if any detail needs a correction.",
    updatedAt: null,
  },
  {
    key: "follow_up_email" as const,
    title: "Follow-up email",
    body: "Hello {{lead}}, following up on our last conversation. Please let {{company}} know a suitable time if you still need assistance.",
    updatedAt: null,
  },
];
