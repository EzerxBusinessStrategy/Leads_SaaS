const colorFields = [
  "primaryColor",
  "accentColor",
  "backgroundColor",
  "surfaceColor",
  "textColor",
  "mutedTextColor",
  "borderColor",
  "sidebarBackground",
  "sidebarForeground",
  "headerBackground",
  "activeNavigationBackground",
  "primaryButtonColor",
  "overlayColor",
] as const;

const fontFamilies = [
  "system",
  "Inter",
  "Poppins",
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Manrope",
  "DM Sans",
  "Plus Jakarta Sans",
  "Nunito Sans",
  "Source Sans 3",
  "IBM Plex Sans",
  "Work Sans",
  "Outfit",
  "Urbanist",
  "Arial",
  "Georgia",
  "Verdana",
] as const;
const fontSizes = ["small", "medium", "large", "extra-large"] as const;
const fontWeights = [400, 500, 600, 700] as const;
const cornerPresets = ["rectangular", "default", "rounded", "fully-rounded", "custom"] as const;
const densities = ["compact", "comfortable", "spacious"] as const;
const themeModes = ["light", "dark", "system"] as const;
const backgroundTypes = ["solid", "image"] as const;
const backgroundPositions = ["center", "top", "bottom", "left", "right"] as const;
const backgroundFits = ["cover", "contain"] as const;
const backgroundScopes = ["workspace", "dashboard"] as const;
export const appearanceAssetKinds = ["logo", "favicon", "background"] as const;
export type AppearanceAssetKind = (typeof appearanceAssetKinds)[number];
export const templateKeys = ["quotation", "sales_outreach", "payment_receipt", "follow_up_email"] as const;
export type WorkspaceTemplateKey = (typeof templateKeys)[number];

export type WorkspaceAppearance = {
  workspaceDisplayName: string;
  logoAssetId: string | null;
  faviconAssetId: string | null;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  borderColor: string;
  sidebarBackground: string;
  sidebarForeground: string;
  headerBackground: string;
  activeNavigationBackground: string;
  primaryButtonColor: string;
  fontFamily: (typeof fontFamilies)[number];
  fontSize: (typeof fontSizes)[number];
  bodyFontWeight: (typeof fontWeights)[number];
  headingFontWeight: (typeof fontWeights)[number];
  cornerPreset: (typeof cornerPresets)[number];
  customBorderRadius: number;
  density: (typeof densities)[number];
  themeMode: (typeof themeModes)[number];
  backgroundType: (typeof backgroundTypes)[number];
  backgroundAssetId: string | null;
  backgroundPosition: (typeof backgroundPositions)[number];
  backgroundFit: (typeof backgroundFits)[number];
  backgroundOpacity: number;
  overlayColor: string;
  overlayOpacity: number;
  backgroundBlur: number;
  backgroundScope: (typeof backgroundScopes)[number];
};

const hexPattern = /^#[0-9A-Fa-f]{6}$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function oneOf<T extends string | number>(value: unknown, options: readonly T[]): T | null {
  return options.includes(value as T) ? (value as T) : null;
}

function clamp(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function assetId(value: unknown, kind: AppearanceAssetKind): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (value === kind) return kind;
  if (typeof value === "string" && /^[A-Za-z0-9:_-]{1,200}$/.test(value) && value.endsWith(`:${kind}`)) {
    return kind;
  }
  return undefined;
}

export function defaultWorkspaceAppearance(displayName: string): WorkspaceAppearance {
  return {
    workspaceDisplayName: displayName.trim().slice(0, 120) || "Workspace",
    logoAssetId: null,
    faviconAssetId: null,
    primaryColor: "#2358A7",
    accentColor: "#2358A7",
    backgroundColor: "#F3F6F9",
    surfaceColor: "#FFFFFF",
    textColor: "#182536",
    mutedTextColor: "#66758A",
    borderColor: "#DCE4ED",
    sidebarBackground: "#FFFFFF",
    sidebarForeground: "#182536",
    headerBackground: "#FFFFFF",
    activeNavigationBackground: "#EAF2FF",
    primaryButtonColor: "#2358A7",
    fontFamily: "Arial",
    fontSize: "medium",
    bodyFontWeight: 400,
    headingFontWeight: 600,
    cornerPreset: "default",
    customBorderRadius: 10,
    density: "comfortable",
    themeMode: "light",
    backgroundType: "solid",
    backgroundAssetId: null,
    backgroundPosition: "center",
    backgroundFit: "cover",
    backgroundOpacity: 1,
    overlayColor: "#FFFFFF",
    overlayOpacity: 0,
    backgroundBlur: 0,
    backgroundScope: "workspace",
  };
}

export function readWorkspaceAppearance(value: unknown): WorkspaceAppearance | string {
  const row = asRecord(value);
  if (!row) return "Enter valid appearance settings.";
  const displayName = typeof row.workspaceDisplayName === "string" ? row.workspaceDisplayName.trim() : "";
  if (!displayName || displayName.length > 120) return "Enter a workspace name.";
  const result = defaultWorkspaceAppearance(displayName);
  for (const field of colorFields) {
    const color = typeof row[field] === "string" ? row[field].trim() : "";
    if (!hexPattern.test(color)) return "Enter valid appearance colors.";
    result[field] = color.toUpperCase();
  }
  const fontFamily = oneOf(row.fontFamily, fontFamilies);
  const fontSize = oneOf(row.fontSize, fontSizes);
  const bodyFontWeight = oneOf(row.bodyFontWeight, fontWeights);
  const headingFontWeight = oneOf(row.headingFontWeight, fontWeights);
  const cornerPreset = oneOf(row.cornerPreset, cornerPresets);
  const density = oneOf(row.density, densities);
  const themeMode = oneOf(row.themeMode, themeModes);
  const backgroundType = oneOf(row.backgroundType, backgroundTypes);
  const backgroundPosition = oneOf(row.backgroundPosition, backgroundPositions);
  const backgroundFit = oneOf(row.backgroundFit, backgroundFits);
  const backgroundScope = oneOf(row.backgroundScope, backgroundScopes);
  const customBorderRadius = clamp(row.customBorderRadius, 0, 32);
  const backgroundOpacity = clamp(row.backgroundOpacity, 0, 1);
  const overlayOpacity = clamp(row.overlayOpacity, 0, 1);
  const backgroundBlur = clamp(row.backgroundBlur, 0, 20);
  if (
    !fontFamily ||
    !fontSize ||
    bodyFontWeight === null ||
    headingFontWeight === null ||
    !cornerPreset ||
    !density ||
    !themeMode ||
    !backgroundType ||
    !backgroundPosition ||
    !backgroundFit ||
    !backgroundScope ||
    customBorderRadius === null ||
    backgroundOpacity === null ||
    overlayOpacity === null ||
    backgroundBlur === null
  ) {
    return "Enter valid appearance settings.";
  }
  const logoAssetId = assetId(row.logoAssetId, "logo");
  const faviconAssetId = assetId(row.faviconAssetId, "favicon");
  const backgroundAssetId = assetId(row.backgroundAssetId, "background");
  if (logoAssetId === undefined || faviconAssetId === undefined || backgroundAssetId === undefined) {
    return "Choose valid brand images.";
  }
  return {
    ...result,
    logoAssetId,
    faviconAssetId,
    backgroundAssetId,
    fontFamily,
    fontSize,
    bodyFontWeight,
    headingFontWeight,
    cornerPreset,
    customBorderRadius,
    density,
    themeMode,
    backgroundType,
    backgroundPosition,
    backgroundFit,
    backgroundOpacity,
    overlayOpacity,
    backgroundBlur,
    backgroundScope,
  };
}

export function parseWorkspaceAppearance(value: unknown, displayName: string): WorkspaceAppearance {
  const parsed = readWorkspaceAppearance(value);
  return typeof parsed === "string" ? defaultWorkspaceAppearance(displayName) : parsed;
}

function detectImage(bytes: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (bytes.length >= 3 && bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function readAppearanceAsset(
  kind: string,
  body: Record<string, unknown>,
): { kind: AppearanceAssetKind; dataBase64: string | null } | string {
  if (!appearanceAssetKinds.includes(kind as AppearanceAssetKind)) return "Choose a logo, favicon, or background image.";
  if (body.dataBase64 === null || body.dataBase64 === "") {
    return { kind: kind as AppearanceAssetKind, dataBase64: null };
  }
  const raw = typeof body.dataBase64 === "string" ? body.dataBase64.trim() : "";
  const encoded = raw.includes(",") ? raw.slice(raw.indexOf(",") + 1) : raw;
  const dataBase64 = encoded.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64) || dataBase64.length % 4 !== 0) {
    return "The image could not be read.";
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(dataBase64, "base64");
  } catch {
    return "The image could not be read.";
  }
  if (bytes.length < 12 || bytes.length > 2 * 1024 * 1024) return "The image must be 2 MB or smaller.";
  if (!detectImage(bytes)) return "Choose a PNG, JPEG, or WebP image.";
  return { kind: kind as AppearanceAssetKind, dataBase64 };
}

export function readLeadPipeline(body: Record<string, unknown>): string[] | string {
  if (!Array.isArray(body.stages)) return "Enter the lead stages.";
  if (body.stages.length < 2 || body.stages.length > 12) return "A pipeline needs between 2 and 12 stages.";
  const stages: string[] = [];
  const seen = new Set<string>();
  for (const value of body.stages) {
    if (typeof value !== "string") return "Every stage needs a name.";
    const name = value.trim();
    if (!name || name.length > 60) return "Every stage needs a name of 60 characters or fewer.";
    const key = name.toLowerCase();
    if (seen.has(key)) return "Stage names must be unique.";
    seen.add(key);
    stages.push(name);
  }
  return stages;
}

export function readWorkspaceTemplate(
  key: string,
  body: Record<string, unknown>,
): { key: WorkspaceTemplateKey; title: string; body: string } | string {
  if (!templateKeys.includes(key as WorkspaceTemplateKey)) return "Choose a known template.";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (!title || title.length > 120) return "Enter a template title.";
  if (!text || text.length > 4000) return "Enter template text of 4,000 characters or fewer.";
  return { key: key as WorkspaceTemplateKey, title, body: text };
}

export function isAppearanceAssetKind(value: string): value is AppearanceAssetKind {
  return appearanceAssetKinds.includes(value as AppearanceAssetKind);
}
