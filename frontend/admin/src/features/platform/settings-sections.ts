export const settingSectionKeys = [
  "profile",
  "branding",
  "invoice_rules",
  "billing_policy",
  "usage_thresholds",
] as const;
export type SettingSectionKey = (typeof settingSectionKeys)[number];

/** Form values are strings (or null for an empty image) so inputs stay editable while typing. */
export type SectionDraft = Record<string, string | null>;

export type SettingSection = {
  key: SettingSectionKey;
  values: SectionDraft;
  version: number;
  updatedAt: string | null;
  updatedBy: string;
};

type Option = { value: string; label: string };

export type SettingField = {
  key: string;
  label: string;
  kind: "text" | "email" | "tel" | "url" | "textarea" | "select" | "number" | "color" | "image";
  help?: string;
  placeholder?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  options?: Option[];
  maxBytes?: number;
  wide?: boolean;
};

export type SettingGroup = { title: string; fields: SettingField[] };

export type SectionDefinition = {
  key: SettingSectionKey;
  title: string;
  navLabel: string;
  groups: SettingGroup[];
};

const localeOptions: Option[] = [
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (United States)" },
  { value: "en-GB", label: "English (United Kingdom)" },
  { value: "en-AE", label: "English (UAE)" },
];
const timezoneOptions: Option[] = [
  { value: "Asia/Kolkata", label: "India Standard Time (Asia/Kolkata)" },
  { value: "Asia/Dubai", label: "Gulf Standard Time (Asia/Dubai)" },
  { value: "Europe/London", label: "London (Europe/London)" },
  { value: "America/New_York", label: "US Eastern (America/New_York)" },
  { value: "UTC", label: "UTC" },
];
const currencyOptions: Option[] = [
  { value: "INR", label: "INR - Indian rupee" },
  { value: "USD", label: "USD - US dollar" },
  { value: "EUR", label: "EUR - Euro" },
  { value: "GBP", label: "GBP - Pound sterling" },
  { value: "AED", label: "AED - UAE dirham" },
];

export const sectionDefinitions: SectionDefinition[] = [
  {
    key: "profile",
    title: "Platform profile",
    navLabel: "Platform profile",
    groups: [
      {
        title: "Identity",
        fields: [
          { key: "productName", label: "Product name", kind: "text", maxLength: 80 },
          { key: "legalEntity", label: "Legal entity", kind: "text", maxLength: 120 },
          { key: "website", label: "Website", kind: "url", placeholder: "https://", maxLength: 200 },
          { key: "taxId", label: "Tax ID", kind: "text", maxLength: 40 },
          { key: "registeredAddress", label: "Registered address", kind: "textarea", maxLength: 240, wide: true },
        ],
      },
      {
        title: "Support contact",
        fields: [
          { key: "supportEmail", label: "Support email", kind: "email", maxLength: 254 },
          { key: "supportPhone", label: "Support phone", kind: "tel", placeholder: "+91 ", maxLength: 20 },
        ],
      },
      {
        title: "Regional defaults",
        fields: [
          { key: "defaultLocale", label: "Locale", kind: "select", options: localeOptions },
          { key: "defaultTimezone", label: "Timezone", kind: "select", options: timezoneOptions },
          { key: "defaultCurrency", label: "Currency", kind: "select", options: currencyOptions },
        ],
      },
    ],
  },
  {
    key: "branding",
    title: "Branding",
    navLabel: "Branding",
    groups: [
      {
        title: "Platform identity",
        fields: [
          { key: "logoDataUrl", label: "Platform logo", kind: "image", maxBytes: 180000, help: "PNG, JPEG, or WebP under 180 KB" },
          { key: "faviconDataUrl", label: "Favicon", kind: "image", maxBytes: 70000, help: "PNG, JPEG, or WebP under 70 KB" },
          { key: "accentColor", label: "Accent color", kind: "color" },
        ],
      },
      {
        title: "Sign-in screen",
        fields: [
          { key: "loginHeadline", label: "Headline", kind: "text", maxLength: 80 },
          { key: "loginMessage", label: "Message", kind: "textarea", maxLength: 200, wide: true },
        ],
      },
      {
        title: "System emails",
        fields: [
          { key: "emailSenderName", label: "Sender name", kind: "text", maxLength: 60, help: "Shown as the From name." },
          { key: "emailLogoDataUrl", label: "Email logo", kind: "image", maxBytes: 180000, help: "PNG, JPEG, or WebP under 180 KB" },
        ],
      },
    ],
  },
  {
    key: "invoice_rules",
    title: "Invoice numbering and display",
    navLabel: "Invoices",
    groups: [
      {
        title: "Numbering",
        fields: [
          { key: "startNumber", label: "Next number starts at", kind: "number", min: 1, max: 999999 },
          { key: "numberPadding", label: "Number length", kind: "number", min: 3, max: 9, help: "Digits including leading zeros." },
          {
            key: "resetPeriod",
            label: "Restart numbering",
            kind: "select",
            options: [
              { value: "never", label: "Never" },
              { value: "yearly", label: "Every year" },
              { value: "monthly", label: "Every month" },
            ],
            help: "A year or month is added to the number when numbering restarts.",
          },
        ],
      },
      {
        title: "Tax and currency display",
        fields: [
          { key: "taxLabel", label: "Tax label", kind: "text", maxLength: 20 },
          {
            key: "taxMode",
            label: "Tax breakdown",
            kind: "select",
            options: [
              { value: "none", label: "Do not show a breakdown" },
              { value: "inclusive", label: "Show tax included in the amount" },
            ],
            help: "The amount payable never changes.",
          },
          { key: "taxRatePercent", label: "Tax rate", kind: "number", min: 0, max: 100, step: 0.01, suffix: "%" },
          {
            key: "currencyDisplay",
            label: "Currency display",
            kind: "select",
            options: [
              { value: "symbol", label: "Symbol (\u20B91,499.00)" },
              { value: "code", label: "Code (INR 1,499.00)" },
            ],
          },
        ],
      },
    ],
  },
  {
    key: "billing_policy",
    title: "Billing and subscription policy",
    navLabel: "Billing policy",
    groups: [
      {
        title: "Trials and grace",
        fields: [
          { key: "trialDays", label: "Trial length", kind: "number", min: 0, max: 90, suffix: "days" },
          { key: "graceDays", label: "Grace period", kind: "number", min: 0, max: 60, suffix: "days", help: "After the renewal date passes, before suspension." },
        ],
      },
      {
        title: "Suspension and renewals",
        fields: [
          {
            key: "suspensionBehavior",
            label: "When an account is suspended",
            kind: "select",
            options: [
              { value: "read_only", label: "Read-only access" },
              { value: "blocked", label: "Block access" },
            ],
          },
          {
            key: "renewalReminderDays",
            label: "Renewal reminders",
            kind: "text",
            placeholder: "14, 7, 1",
            help: "Days before renewal, up to 5, separated by commas.",
          },
          {
            key: "proration",
            label: "Proration on plan change",
            kind: "select",
            options: [
              { value: "none", label: "No proration" },
              { value: "daily", label: "Prorate by day" },
            ],
          },
        ],
      },
    ],
  },
  {
    key: "usage_thresholds",
    title: "Usage thresholds",
    navLabel: "Usage thresholds",
    groups: [
      {
        title: "Warning thresholds",
        fields: [
          { key: "storageWarningPercent", label: "Storage", kind: "number", min: 50, max: 99, suffix: "%" },
          { key: "emailWarningPercent", label: "Email", kind: "number", min: 50, max: 99, suffix: "%" },
          { key: "apiWarningPercent", label: "API requests", kind: "number", min: 50, max: 99, suffix: "%" },
        ],
      },
      {
        title: "At the limit and metering",
        fields: [
          {
            key: "limitAction",
            label: "When a limit is reached",
            kind: "select",
            options: [
              { value: "notify_only", label: "Notify only" },
              { value: "restrict_usage", label: "Restrict further usage" },
            ],
          },
          {
            key: "storageCollectionMinutes",
            label: "Storage collection interval",
            kind: "select",
            options: [
              { value: "15", label: "Every 15 minutes" },
              { value: "30", label: "Every 30 minutes" },
              { value: "45", label: "Every 45 minutes" },
              { value: "60", label: "Every hour" },
              { value: "120", label: "Every 2 hours" },
              { value: "360", label: "Every 6 hours" },
              { value: "720", label: "Every 12 hours" },
              { value: "1440", label: "Every 24 hours" },
            ],
          },
        ],
      },
    ],
  },
];

export function sectionDefinition(key: SettingSectionKey) {
  return sectionDefinitions.find((definition) => definition.key === key) ?? sectionDefinitions[0]!;
}

/** Converts server values into editable form strings. */
export function toDraft(values: Record<string, unknown>): SectionDraft {
  const draft: SectionDraft = {};
  for (const [name, value] of Object.entries(values)) {
    if (name === "taxRateBasisPoints" && typeof value === "number") {
      draft.taxRatePercent = String(value / 100);
    } else if (Array.isArray(value)) {
      draft[name] = value.join(", ");
    } else if (typeof value === "number") {
      draft[name] = String(value);
    } else if (typeof value === "string" || value === null) {
      draft[name] = value;
    }
  }
  return draft;
}

/** Converts form strings into the request body; the API remains the validator. */
export function toPayload(key: SettingSectionKey, draft: SectionDraft): Record<string, unknown> {
  if (key !== "invoice_rules") return { ...draft };
  const { taxRatePercent, ...rest } = draft;
  const percent = taxRatePercent === null || taxRatePercent === "" ? Number.NaN : Number(taxRatePercent);
  return { ...rest, taxRateBasisPoints: Number.isFinite(percent) ? Math.round(percent * 100) : null };
}

export function isDirty(left: SectionDraft, right: SectionDraft) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const name of keys) {
    if ((left[name] ?? null) !== (right[name] ?? null)) return true;
  }
  return false;
}

export function readSettingSections(body: unknown): SettingSection[] | null {
  if (!body || typeof body !== "object" || !("sections" in body) || !Array.isArray(body.sections)) return null;
  const sections: SettingSection[] = [];
  for (const entry of body.sections) {
    const section = readSettingSection(entry);
    if (section) sections.push(section);
  }
  return sections.length === settingSectionKeys.length ? sections : null;
}

export function readSettingSection(body: unknown): SettingSection | null {
  if (!body || typeof body !== "object") return null;
  const row = body as Record<string, unknown>;
  const key = settingSectionKeys.find((candidate) => candidate === row.key);
  if (!key || !row.values || typeof row.values !== "object" || Array.isArray(row.values)) return null;
  if (typeof row.version !== "number") return null;
  return {
    key,
    values: toDraft(row.values as Record<string, unknown>),
    version: row.version,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
    updatedBy: typeof row.updatedBy === "string" ? row.updatedBy : "",
  };
}

/** Example number built from the current invoice numbering draft; empty when inputs are invalid. */
export function previewInvoiceNumber(prefix: string, draft: SectionDraft, now = new Date()) {
  const start = Number(draft.startNumber);
  const padding = Number(draft.numberPadding);
  if (!Number.isInteger(start) || start < 1 || !Number.isInteger(padding) || padding < 3 || padding > 9) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "Asia/Kolkata" }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const period = draft.resetPeriod === "yearly" ? `${year}-` : draft.resetPeriod === "monthly" ? `${year}${month}-` : "";
  return `${prefix}${period}${String(start).padStart(padding, "0")}`;
}

export function formatSavedAt(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date)} IST`;
}
