export const settingSectionKeys = [
  "profile",
  "branding",
  "invoice_rules",
  "billing_policy",
  "usage_thresholds",
] as const;
export type SettingSectionKey = (typeof settingSectionKeys)[number];

export const settingSectionLabels: Record<SettingSectionKey, string> = {
  profile: "Platform profile",
  branding: "Branding",
  invoice_rules: "Invoice numbering and display",
  billing_policy: "Billing and subscription policy",
  usage_thresholds: "Usage thresholds",
};

export const localeOptions = ["en-IN", "en-US", "en-GB", "en-AE"] as const;
export const timezoneOptions = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
  "UTC",
] as const;
export const currencyOptions = ["INR", "USD", "EUR", "GBP", "AED"] as const;
export const resetPeriodOptions = ["never", "yearly", "monthly"] as const;
export const taxModeOptions = ["none", "inclusive"] as const;
export const currencyDisplayOptions = ["symbol", "code"] as const;
export const suspensionOptions = ["read_only", "blocked"] as const;
export const prorationOptions = ["none", "daily"] as const;
export const limitActionOptions = ["notify_only", "restrict_usage"] as const;
export const collectionMinuteOptions = [15, 30, 45, 60, 120, 360, 720, 1440] as const;

export type ProfileSettings = {
  productName: string;
  supportEmail: string;
  supportPhone: string;
  website: string;
  legalEntity: string;
  registeredAddress: string;
  taxId: string;
  defaultLocale: (typeof localeOptions)[number];
  defaultTimezone: (typeof timezoneOptions)[number];
  defaultCurrency: (typeof currencyOptions)[number];
};

export type BrandingSettings = {
  logoDataUrl: string | null;
  faviconDataUrl: string | null;
  accentColor: string;
  loginHeadline: string;
  loginMessage: string;
  emailSenderName: string;
  emailLogoDataUrl: string | null;
};

export type InvoiceRulesSettings = {
  startNumber: number;
  numberPadding: number;
  resetPeriod: (typeof resetPeriodOptions)[number];
  taxLabel: string;
  taxMode: (typeof taxModeOptions)[number];
  taxRateBasisPoints: number;
  currencyDisplay: (typeof currencyDisplayOptions)[number];
};

export type BillingPolicySettings = {
  trialDays: number;
  graceDays: number;
  suspensionBehavior: (typeof suspensionOptions)[number];
  renewalReminderDays: number[];
  proration: (typeof prorationOptions)[number];
};

export type UsageThresholdSettings = {
  storageWarningPercent: number;
  emailWarningPercent: number;
  apiWarningPercent: number;
  limitAction: (typeof limitActionOptions)[number];
  storageCollectionMinutes: (typeof collectionMinuteOptions)[number];
};

export type SettingSectionValues = {
  profile: ProfileSettings;
  branding: BrandingSettings;
  invoice_rules: InvoiceRulesSettings;
  billing_policy: BillingPolicySettings;
  usage_thresholds: UsageThresholdSettings;
};

export const defaultSettingSections: SettingSectionValues = {
  profile: {
    productName: "CRMS",
    supportEmail: "",
    supportPhone: "",
    website: "",
    legalEntity: "",
    registeredAddress: "",
    taxId: "",
    defaultLocale: "en-IN",
    defaultTimezone: "Asia/Kolkata",
    defaultCurrency: "INR",
  },
  branding: {
    logoDataUrl: null,
    faviconDataUrl: null,
    accentColor: "#2257a6",
    loginHeadline: "Manage your platform in one place.",
    loginMessage: "Review customer workspaces, plans, and platform operations.",
    emailSenderName: "CRMS",
    emailLogoDataUrl: null,
  },
  invoice_rules: {
    startNumber: 1,
    numberPadding: 6,
    resetPeriod: "never",
    taxLabel: "GST",
    taxMode: "none",
    taxRateBasisPoints: 0,
    currencyDisplay: "symbol",
  },
  billing_policy: {
    trialDays: 14,
    graceDays: 7,
    suspensionBehavior: "read_only",
    renewalReminderDays: [14, 7, 1],
    proration: "none",
  },
  usage_thresholds: {
    storageWarningPercent: 80,
    emailWarningPercent: 80,
    apiWarningPercent: 80,
    limitAction: "notify_only",
    storageCollectionMinutes: 45,
  },
};

export type StoredSettingSection<K extends SettingSectionKey = SettingSectionKey> = {
  key: K;
  values: SettingSectionValues[K];
  version: number;
  updatedAt: string | null;
  updatedBy: string;
};

const colorPattern = /^#[0-9a-fA-F]{6}$/;
const imagePattern = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+0-9][0-9 ()-]{5,19}$/;
const maxLogoLength = 240000;
const maxFaviconLength = 100000;

export function isSettingSectionKey(value: unknown): value is SettingSectionKey {
  return typeof value === "string" && (settingSectionKeys as readonly string[]).includes(value);
}

/** Returns validated values or a user-facing error message. */
export function readSettingSection<K extends SettingSectionKey>(
  key: K,
  body: unknown,
): SettingSectionValues[K] | string;
export function readSettingSection(
  key: SettingSectionKey,
  body: unknown,
): SettingSectionValues[SettingSectionKey] | string {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Enter the settings values.";
  }
  const input = body as Record<string, unknown>;
  switch (key) {
    case "profile":
      return readProfile(input);
    case "branding":
      return readBranding(input);
    case "invoice_rules":
      return readInvoiceRules(input);
    case "billing_policy":
      return readBillingPolicy(input);
    case "usage_thresholds":
      return readUsageThresholds(input);
    default: {
      const exhaustive: never = key;
      return exhaustive;
    }
  }
}

/** Merges stored values over the section defaults; invalid stored values fall back to defaults. */
export function resolveSettingSection<K extends SettingSectionKey>(
  key: K,
  stored: unknown,
): SettingSectionValues[K];
export function resolveSettingSection(
  key: SettingSectionKey,
  stored: unknown,
): SettingSectionValues[SettingSectionKey] {
  const defaults = defaultSettingSections[key];
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return defaults;
  const merged = { ...defaults, ...(stored as Record<string, unknown>) };
  const parsed = readSettingSection(key, merged);
  return typeof parsed === "string" ? defaults : parsed;
}

export function parseStoredSettingSections(value: unknown): StoredSettingSection[] {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((entry): StoredSettingSection[] => {
    const section = parseStoredSettingSection(entry);
    return section ? [section] : [];
  });
}

export function parseStoredSettingSection(value: unknown): StoredSettingSection | null {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  if (!isSettingSectionKey(row.key)) return null;
  const version = typeof row.version === "number" ? row.version : Number(row.version);
  if (!Number.isInteger(version) || version < 1) return null;
  return {
    key: row.key,
    values: resolveSettingSection(row.key, row.values),
    version,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
    updatedBy: typeof row.updatedBy === "string" ? row.updatedBy : "",
  } as StoredSettingSection;
}

/** All sections in key order, using defaults (version 0) for sections that were never saved. */
export function mergeSettingSections(stored: StoredSettingSection[]): StoredSettingSection[] {
  return settingSectionKeys.map((key): StoredSettingSection => {
    const found = stored.find((section) => section.key === key);
    if (found) return found;
    return {
      key,
      values: defaultSettingSections[key],
      version: 0,
      updatedAt: null,
      updatedBy: "",
    } as StoredSettingSection;
  });
}

export function readExpectedVersion(value: unknown): number | string {
  const version = typeof value === "string" ? Number(value) : value;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    return "Reload the settings before saving.";
  }
  return version;
}

export function settingSectionRpcMessage(error: { message?: string; code?: string } | null) {
  const message = error?.message ?? "";
  if (/setting_conflict/i.test(message) || error?.code === "40001") {
    return {
      status: 409 as const,
      message: "These settings were changed by someone else. Reload and apply your changes again.",
    };
  }
  if (/invalid_setting_section/i.test(message) || error?.code === "22023") {
    return { status: 400 as const, message: "Enter valid settings." };
  }
  return { status: 503 as const, message: "Platform settings are unavailable." };
}

export function formatBasisPoints(basisPoints: number) {
  const whole = Math.trunc(basisPoints / 100);
  const fraction = basisPoints % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
}

function readProfile(input: Record<string, unknown>): ProfileSettings | string {
  const productName = readText(input.productName, 80);
  const supportEmail = readText(input.supportEmail, 254);
  const supportPhone = readText(input.supportPhone, 20);
  const website = readText(input.website, 200);
  const legalEntity = readText(input.legalEntity, 120);
  const registeredAddress = readText(input.registeredAddress, 240);
  const taxId = readText(input.taxId, 40);
  if (!productName) return "Enter a product name of 80 characters or fewer.";
  if (supportEmail === null || (supportEmail && !emailPattern.test(supportEmail))) {
    return "Enter a valid support email address.";
  }
  if (supportPhone === null || (supportPhone && !phonePattern.test(supportPhone))) {
    return "Enter a valid support phone number.";
  }
  if (website === null || (website && !isHttpsUrl(website))) {
    return "Enter a website address that starts with https://.";
  }
  if (legalEntity === null) return "Legal entity must be 120 characters or fewer.";
  if (registeredAddress === null) return "Registered address must be 240 characters or fewer.";
  if (taxId === null) return "Tax ID must be 40 characters or fewer.";
  const defaultLocale = readOption(input.defaultLocale, localeOptions);
  const defaultTimezone = readOption(input.defaultTimezone, timezoneOptions);
  const defaultCurrency = readOption(input.defaultCurrency, currencyOptions);
  if (!defaultLocale) return "Choose a default locale.";
  if (!defaultTimezone) return "Choose a default timezone.";
  if (!defaultCurrency) return "Choose a default currency.";
  return {
    productName,
    supportEmail: supportEmail ?? "",
    supportPhone: supportPhone ?? "",
    website: website ?? "",
    legalEntity: legalEntity ?? "",
    registeredAddress: registeredAddress ?? "",
    taxId: taxId ?? "",
    defaultLocale,
    defaultTimezone,
    defaultCurrency,
  };
}

function readBranding(input: Record<string, unknown>): BrandingSettings | string {
  const accentColor = typeof input.accentColor === "string" ? input.accentColor.trim() : "";
  const loginHeadline = readText(input.loginHeadline, 80);
  const loginMessage = readText(input.loginMessage, 200);
  const emailSenderName = readText(input.emailSenderName, 60);
  if (!colorPattern.test(accentColor)) return "Enter an accent color as a 6-digit hex value.";
  if (!loginHeadline) return "Enter a login headline of 80 characters or fewer.";
  if (loginMessage === null) return "Login message must be 200 characters or fewer.";
  if (!emailSenderName) return "Enter an email sender name of 60 characters or fewer.";
  if (/[<>\r\n"]/.test(emailSenderName)) return "Email sender name cannot contain < > or quotes.";
  const logoDataUrl = readImage(input.logoDataUrl, maxLogoLength);
  const faviconDataUrl = readImage(input.faviconDataUrl, maxFaviconLength);
  const emailLogoDataUrl = readImage(input.emailLogoDataUrl, maxLogoLength);
  if (logoDataUrl === undefined) return "Upload a PNG, JPEG, or WebP logo smaller than 180 KB.";
  if (faviconDataUrl === undefined) return "Upload a PNG, JPEG, or WebP favicon smaller than 70 KB.";
  if (emailLogoDataUrl === undefined) {
    return "Upload a PNG, JPEG, or WebP email logo smaller than 180 KB.";
  }
  return {
    logoDataUrl,
    faviconDataUrl,
    accentColor,
    loginHeadline,
    loginMessage: loginMessage ?? "",
    emailSenderName,
    emailLogoDataUrl,
  };
}

function readInvoiceRules(input: Record<string, unknown>): InvoiceRulesSettings | string {
  const startNumber = readInteger(input.startNumber, 1, 999999);
  const numberPadding = readInteger(input.numberPadding, 3, 9);
  const taxRateBasisPoints = readInteger(input.taxRateBasisPoints, 0, 10000);
  const taxLabel = readText(input.taxLabel, 20);
  const resetPeriod = readOption(input.resetPeriod, resetPeriodOptions);
  const taxMode = readOption(input.taxMode, taxModeOptions);
  const currencyDisplay = readOption(input.currencyDisplay, currencyDisplayOptions);
  if (startNumber === null) return "Starting number must be a whole number from 1 to 999999.";
  if (numberPadding === null) return "Number length must be a whole number from 3 to 9.";
  if (String(startNumber).length > numberPadding) {
    return "Number length must be long enough for the starting number.";
  }
  if (!resetPeriod) return "Choose when numbering restarts.";
  if (!taxLabel) return "Enter a tax label of 20 characters or fewer.";
  if (!taxMode) return "Choose how tax is shown on invoices.";
  if (taxRateBasisPoints === null) return "Tax rate must be between 0% and 100%.";
  if (taxMode === "inclusive" && taxRateBasisPoints === 0) {
    return "Enter a tax rate above 0% or choose No tax breakdown.";
  }
  if (!currencyDisplay) return "Choose how currency is shown.";
  return {
    startNumber,
    numberPadding,
    resetPeriod,
    taxLabel,
    taxMode,
    taxRateBasisPoints,
    currencyDisplay,
  };
}

function readBillingPolicy(input: Record<string, unknown>): BillingPolicySettings | string {
  const trialDays = readInteger(input.trialDays, 0, 90);
  const graceDays = readInteger(input.graceDays, 0, 60);
  const suspensionBehavior = readOption(input.suspensionBehavior, suspensionOptions);
  const proration = readOption(input.proration, prorationOptions);
  const reminders = readReminderDays(input.renewalReminderDays);
  if (trialDays === null) return "Trial length must be a whole number from 0 to 90 days.";
  if (graceDays === null) return "Grace period must be a whole number from 0 to 60 days.";
  if (!suspensionBehavior) return "Choose what happens when an account is suspended.";
  if (reminders === null) {
    return "Enter up to 5 different reminder days from 1 to 90, for example 14, 7, 1.";
  }
  if (!proration) return "Choose a proration rule.";
  return {
    trialDays,
    graceDays,
    suspensionBehavior,
    renewalReminderDays: reminders,
    proration,
  };
}

function readUsageThresholds(input: Record<string, unknown>): UsageThresholdSettings | string {
  const storageWarningPercent = readInteger(input.storageWarningPercent, 50, 99);
  const emailWarningPercent = readInteger(input.emailWarningPercent, 50, 99);
  const apiWarningPercent = readInteger(input.apiWarningPercent, 50, 99);
  const limitAction = readOption(input.limitAction, limitActionOptions);
  const collectionMinutes = readInteger(input.storageCollectionMinutes, 15, 1440);
  if (storageWarningPercent === null) return "Storage warning must be from 50% to 99%.";
  if (emailWarningPercent === null) return "Email warning must be from 50% to 99%.";
  if (apiWarningPercent === null) return "API warning must be from 50% to 99%.";
  if (!limitAction) return "Choose what happens when a limit is reached.";
  const storageCollectionMinutes = collectionMinuteOptions.find((value) => value === collectionMinutes);
  if (!storageCollectionMinutes) return "Choose a storage collection interval from the list.";
  return {
    storageWarningPercent,
    emailWarningPercent,
    apiWarningPercent,
    limitAction,
    storageCollectionMinutes,
  };
}

function readReminderDays(value: unknown): number[] | null {
  const source: unknown[] | null = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",").map((item) => item.trim()).filter((item) => item !== "")
      : null;
  if (!source || source.length > 5) return null;
  const days: number[] = [];
  for (const entry of source) {
    const day = readInteger(entry, 1, 90);
    if (day === null || days.includes(day)) return null;
    days.push(day);
  }
  return days.sort((left, right) => right - left);
}

function readInteger(value: unknown, min: number, max: number): number | null {
  const parsed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : null;
}

function readOption<T extends readonly string[]>(value: unknown, options: T): T[number] | null {
  return typeof value === "string" ? (options.find((option) => option === value) ?? null) : null;
}

function readText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > max ? null : text;
}

/** Returns null (no image), a validated data URL, or undefined when the value is invalid. */
function readImage(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const image = value.trim();
  return imagePattern.test(image) && image.length <= maxLength ? image : undefined;
}

function isHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
