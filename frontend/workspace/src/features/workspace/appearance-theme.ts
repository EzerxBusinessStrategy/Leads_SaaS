export type TenantFontFamily =
  | "system"
  | "Inter"
  | "Poppins"
  | "Roboto"
  | "Open Sans"
  | "Lato"
  | "Montserrat"
  | "Manrope"
  | "DM Sans"
  | "Plus Jakarta Sans"
  | "Nunito Sans"
  | "Source Sans 3"
  | "IBM Plex Sans"
  | "Work Sans"
  | "Outfit"
  | "Urbanist"
  | "Arial"
  | "Georgia"
  | "Verdana";
export type TenantFontSize = "small" | "medium" | "large" | "extra-large";
export const tenantFontSizePixels: Record<TenantFontSize, number> = {
  small: 12,
  medium: 14,
  large: 16,
  "extra-large": 18,
};
export const tenantFontScale = (fontSize: TenantFontSize) =>
  tenantFontSizePixels[fontSize] / tenantFontSizePixels.medium;
export type TenantFontWeight = 400 | 500 | 600 | 700;
export type TenantCornerPreset = "rectangular" | "default" | "rounded" | "fully-rounded" | "custom";
export type TenantLayoutDensity = "compact" | "comfortable" | "spacious";
export type TenantThemeMode = "light" | "dark" | "system";
export type TenantBackgroundType = "solid" | "image";
export type TenantBackgroundPosition = "center" | "top" | "bottom" | "left" | "right";
export type TenantBackgroundFit = "cover" | "contain";
export type TenantBackgroundScope = "workspace" | "dashboard";
export type TenantAssetKind = "logo" | "favicon" | "background";

export type TenantAppearance = Readonly<{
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
  fontFamily: TenantFontFamily;
  fontSize: TenantFontSize;
  bodyFontWeight: TenantFontWeight;
  headingFontWeight: TenantFontWeight;
  cornerPreset: TenantCornerPreset;
  customBorderRadius: number;
  density: TenantLayoutDensity;
  themeMode: TenantThemeMode;
  backgroundType: TenantBackgroundType;
  backgroundAssetId: string | null;
  backgroundPosition: TenantBackgroundPosition;
  backgroundFit: TenantBackgroundFit;
  backgroundOpacity: number;
  overlayColor: string;
  overlayOpacity: number;
  backgroundBlur: number;
  backgroundScope: TenantBackgroundScope;
}>;

export type AppearanceAssetChanges = {
  logo?: File | null;
  favicon?: File | null;
  background?: File | null;
};

export type AppearanceAssetUrls = Readonly<Record<string, string | undefined>>;
export type AppearanceAssetIds = Partial<
  Pick<TenantAppearance, "logoAssetId" | "faviconAssetId" | "backgroundAssetId">
>;
export type RGBColor = Readonly<{ r: number; g: number; b: number }>;
export type HSLColor = Readonly<{ h: number; s: number; l: number }>;

const DEFAULT_PRIMARY = "#2358A7";
const COLOR_FIELDS = [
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
] as const satisfies readonly (keyof TenantAppearance)[];
const FONT_FAMILIES = [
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
  "Verdana",
  "Georgia",
] as const;
const FONT_SIZES = ["small", "medium", "large", "extra-large"] as const;
const FONT_WEIGHTS = [400, 500, 600, 700] as const;
const CORNER_PRESETS = ["rectangular", "default", "rounded", "fully-rounded", "custom"] as const;
const DENSITIES = ["compact", "comfortable", "spacious"] as const;
const THEME_MODES = ["light", "dark", "system"] as const;
const BACKGROUND_TYPES = ["solid", "image"] as const;
const BACKGROUND_POSITIONS = ["center", "top", "bottom", "left", "right"] as const;
const BACKGROUND_FITS = ["cover", "contain"] as const;
const BACKGROUND_SCOPES = ["workspace", "dashboard"] as const;

export function hexToRgb(value: string): RGBColor | null {
  const hex = value.trim().replace(/^#/, "");
  const expanded = hex.length === 3 ? [...hex].map((part) => `${part}${part}`).join("") : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null;
  return {
    r: Number.parseInt(expanded.slice(0, 2), 16),
    g: Number.parseInt(expanded.slice(2, 4), 16),
    b: Number.parseInt(expanded.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGBColor): string {
  const channel = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RGBColor): HSLColor {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  if (delta !== 0) {
    if (max === red) h = ((green - blue) / delta) % 6;
    else if (max === green) h = (blue - red) / delta + 2;
    else h = (red - green) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const oneDecimal = (value: number) => Math.round(value * 10) / 10;
  return { h: oneDecimal(h), s: oneDecimal(s * 100), l: oneDecimal(l * 100) };
}

export function hslToRgb({ h, s, l }: HSLColor): RGBColor {
  const hue = ((h % 360) + 360) % 360;
  const saturation = Math.min(100, Math.max(0, s)) / 100;
  const lightness = Math.min(100, Math.max(0, l)) / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const section = hue / 60;
  const x = chroma * (1 - Math.abs((section % 2) - 1));
  const [red, green, blue] =
    section < 1
      ? [chroma, x, 0]
      : section < 2
        ? [x, chroma, 0]
        : section < 3
          ? [0, chroma, x]
          : section < 4
            ? [0, x, chroma]
            : section < 5
              ? [x, 0, chroma]
              : [chroma, 0, x];
  const m = lightness - chroma / 2;
  return { r: (red + m) * 255, g: (green + m) * 255, b: (blue + m) * 255 };
}

export function parseColorInput(value: string): string | null {
  const input = value.trim();
  const hex = hexToRgb(input);
  if (hex) return rgbToHex(hex);
  const rgb = input.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(?:1|1\.0+|0?\.\d+))?\s*\)$/i,
  );
  if (rgb) {
    const channels = rgb.slice(1, 4).map(Number);
    if (channels.some((channel) => channel > 255)) return null;
    return rgbToHex({ r: channels[0]!, g: channels[1]!, b: channels[2]! });
  }
  const hsl = input.match(
    /^hsla?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%(?:\s*,\s*(?:1|1\.0+|0?\.\d+))?\s*\)$/i,
  );
  if (hsl) {
    const saturation = Number(hsl[2]);
    const lightness = Number(hsl[3]);
    if (saturation > 100 || lightness > 100) return null;
    return rgbToHex(hslToRgb({ h: Number(hsl[1]), s: saturation, l: lightness }));
  }
  return null;
}

export function relativeLuminance(value: string): number | null {
  const rgb = hexToRgb(value);
  if (!rgb) return null;
  const linear = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

export function contrastRatio(first: string, second: string): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  if (firstLuminance === null || secondLuminance === null) return 0;
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

export function contrastingTextColor(background: string): string {
  return contrastRatio("#000000", background) >= contrastRatio("#FFFFFF", background)
    ? "#000000"
    : "#FFFFFF";
}

export function fontStackFor(fontFamily: TenantAppearance["fontFamily"]): string {
  if (fontFamily === "system")
    return "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  if (fontFamily === "Arial") return "Arial, Helvetica, sans-serif";
  if (fontFamily === "Verdana") return "Verdana, Geneva, sans-serif";
  if (fontFamily === "Georgia") return "Georgia, 'Times New Roman', serif";
  return `'${fontFamily}', system-ui, -apple-system, 'Segoe UI', sans-serif`;
}

export function defaultTenantAppearance(
  workspaceDisplayName: string,
  primaryColor: string,
): TenantAppearance {
  const primary = parseColorInput(primaryColor) ?? DEFAULT_PRIMARY;
  return {
    workspaceDisplayName: workspaceDisplayName.trim().slice(0, 120) || "Workspace",
    logoAssetId: null,
    faviconAssetId: null,
    primaryColor: primary,
    accentColor: primary,
    backgroundColor: "#F3F6F9",
    surfaceColor: "#FFFFFF",
    textColor: "#182536",
    mutedTextColor: "#66758A",
    borderColor: "#DCE4ED",
    sidebarBackground: "#FFFFFF",
    sidebarForeground: "#182536",
    headerBackground: "#FFFFFF",
    activeNavigationBackground: "#EAF2FF",
    primaryButtonColor: primary,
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function oneOf<T extends string | number>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function safeAssetId(value: unknown): string | null {
  return typeof value === "string" && value.length <= 200 && /^[A-Za-z0-9:_-]+$/.test(value)
    ? value
    : null;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function parseTenantAppearance(
  value: unknown,
  fallback: TenantAppearance,
): TenantAppearance {
  if (!isRecord(value)) return { ...fallback };
  const result: TenantAppearance = {
    ...fallback,
    workspaceDisplayName:
      typeof value.workspaceDisplayName === "string" && value.workspaceDisplayName.trim()
        ? value.workspaceDisplayName.trim().slice(0, 120)
        : fallback.workspaceDisplayName,
    logoAssetId: safeAssetId(value.logoAssetId),
    faviconAssetId: safeAssetId(value.faviconAssetId),
    fontFamily: oneOf(value.fontFamily, FONT_FAMILIES, fallback.fontFamily),
    fontSize: oneOf(value.fontSize, FONT_SIZES, fallback.fontSize),
    bodyFontWeight: oneOf(value.bodyFontWeight, FONT_WEIGHTS, fallback.bodyFontWeight),
    headingFontWeight: oneOf(value.headingFontWeight, FONT_WEIGHTS, fallback.headingFontWeight),
    cornerPreset: oneOf(value.cornerPreset, CORNER_PRESETS, fallback.cornerPreset),
    customBorderRadius: clampNumber(value.customBorderRadius, fallback.customBorderRadius, 0, 32),
    density: oneOf(value.density, DENSITIES, fallback.density),
    themeMode: oneOf(value.themeMode, THEME_MODES, fallback.themeMode),
    backgroundType: oneOf(value.backgroundType, BACKGROUND_TYPES, fallback.backgroundType),
    backgroundAssetId: safeAssetId(value.backgroundAssetId),
    backgroundPosition: oneOf(
      value.backgroundPosition,
      BACKGROUND_POSITIONS,
      fallback.backgroundPosition,
    ),
    backgroundFit: oneOf(value.backgroundFit, BACKGROUND_FITS, fallback.backgroundFit),
    backgroundOpacity: clampNumber(value.backgroundOpacity, fallback.backgroundOpacity, 0, 1),
    overlayOpacity: clampNumber(value.overlayOpacity, fallback.overlayOpacity, 0, 1),
    backgroundBlur: clampNumber(value.backgroundBlur, fallback.backgroundBlur, 0, 20),
    backgroundScope: oneOf(value.backgroundScope, BACKGROUND_SCOPES, fallback.backgroundScope),
  };
  for (const field of COLOR_FIELDS) {
    const parsed = typeof value[field] === "string" ? parseColorInput(value[field]) : null;
    (result as Record<(typeof COLOR_FIELDS)[number], string>)[field] = parsed ?? fallback[field];
  }
  return result;
}

export function appearanceValidationErrors(appearance: TenantAppearance): string[] {
  const errors: string[] = [];
  if (!appearance.workspaceDisplayName.trim()) errors.push("Enter a workspace name.");
  if (contrastRatio(appearance.textColor, appearance.backgroundColor) < 4.5) {
    errors.push("Text and workspace background need a contrast ratio of at least 4.5:1.");
  }
  if (contrastRatio(appearance.textColor, appearance.surfaceColor) < 4.5) {
    errors.push("Text and surface colors need a contrast ratio of at least 4.5:1.");
  }
  if (contrastRatio(appearance.sidebarForeground, appearance.sidebarBackground) < 4.5) {
    errors.push("Sidebar text and background need a contrast ratio of at least 4.5:1.");
  }
  if (contrastRatio(appearance.textColor, appearance.activeNavigationBackground) < 4.5) {
    errors.push("Text and active navigation background need a contrast ratio of at least 4.5:1.");
  }
  if (contrastRatio("#FFFFFF", appearance.primaryButtonColor) < 4.5) {
    errors.push("Button color needs enough contrast with its white label (at least 4.5:1).");
  }
  return errors;
}

const DB_NAME = "crms-tenant-appearance-assets-v1";
const STORE_NAME = "assets";
const MAX_BYTES: Record<TenantAssetKind, number> = {
  logo: 2 * 1024 * 1024,
  favicon: 2 * 1024 * 1024,
  background: 5 * 1024 * 1024,
};
const MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
type StoredAsset = { id: string; blob: Blob };
let databaseRequest: Promise<IDBDatabase> | undefined;

export function validateAppearanceAssetFile(file: File, kind: TenantAssetKind): string | null {
  if (!MIME_TYPES.has(file.type)) return "Choose a PNG, JPEG, or WebP image.";
  if (file.size <= 0) return "The selected image is empty.";
  if (file.size > MAX_BYTES[kind]) {
    return `${kind === "background" ? "Background" : kind === "favicon" ? "Favicon" : "Logo"} images must be ${kind === "background" ? "5 MB" : "2 MB"} or smaller.`;
  }
  return null;
}

function openAssetDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined")
    return Promise.reject(new Error("Browser image storage is unavailable."));
  if (!databaseRequest) {
    databaseRequest = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("Could not open browser image storage."));
      request.onblocked = () =>
        reject(new Error("Browser image storage is blocked by another open tab."));
    }).catch((error: unknown) => {
      databaseRequest = undefined;
      throw error;
    });
  }
  return databaseRequest!;
}

async function hasSupportedRasterSignature(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png =
    bytes.length >= 8 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  const jpeg = bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp =
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return png || jpeg || webp;
}

async function optimizeRaster(file: File, kind: TenantAssetKind): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxDimension = kind === "favicon" ? 512 : kind === "logo" ? 1800 : 2560;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 512 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the selected image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const optimized = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("This browser could not optimize the selected image.")),
        "image/webp",
        0.88,
      );
    });
    return optimized.size < file.size || scale < 1 ? optimized : file;
  } finally {
    bitmap.close();
  }
}

export async function saveAppearanceAssets(
  tenantKey: string,
  changes: AppearanceAssetChanges,
): Promise<AppearanceAssetIds> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(tenantKey))
    throw new Error("A valid workspace key is required for image storage.");
  const entries = Object.entries(changes) as [TenantAssetKind, File | null | undefined][];
  const prepared: { id: string; blob: Blob | null }[] = [];
  for (const [kind, file] of entries) {
    if (file === undefined) continue;
    const id = `${tenantKey}:${kind}`;
    if (file === null) {
      prepared.push({ id, blob: null });
      continue;
    }
    const issue = validateAppearanceAssetFile(file, kind);
    if (issue) throw new Error(issue);
    if (!(await hasSupportedRasterSignature(file)))
      throw new Error("The selected file is not a valid PNG, JPEG, or WebP image.");
    prepared.push({ id, blob: await optimizeRaster(file, kind) });
  }
  if (prepared.length === 0) return {};
  const database = await openAssetDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    for (const asset of prepared) {
      if (asset.blob) store.put({ id: asset.id, blob: asset.blob } satisfies StoredAsset);
      else store.delete(asset.id);
    }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Could not save workspace images."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Workspace image changes were not saved."));
  });
  return Object.fromEntries(
    prepared.map(({ id, blob }) => [
      id.slice(tenantKey.length + 1) === "logo"
        ? "logoAssetId"
        : id.slice(tenantKey.length + 1) === "favicon"
          ? "faviconAssetId"
          : "backgroundAssetId",
      blob ? id : null,
    ]),
  ) as AppearanceAssetIds;
}

export async function loadAppearanceAsset(assetId: string): Promise<Blob | null> {
  if (!/^[A-Za-z0-9_-]{1,128}:(logo|favicon|background)$/.test(assetId)) return null;
  const database = await openAssetDatabase();
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(STORE_NAME, "readonly")
      .objectStore(STORE_NAME)
      .get(assetId);
    request.onsuccess = () => {
      const stored = request.result as StoredAsset | undefined;
      resolve(stored?.blob instanceof Blob ? stored.blob : null);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not load workspace image."));
  });
}
