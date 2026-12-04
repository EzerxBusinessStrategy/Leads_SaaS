import { groups, tenants, type SalesOutreachDocument } from "./mock-data";

export const demoTenantConfigStorageKey = "crms-workspace-tenant-config-v1";

export const demoCurrencyOptions = [
  { code: "INR", label: "Indian Rupee (INR)" },
  { code: "USD", label: "US Dollar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "British Pound (GBP)" },
  { code: "AED", label: "UAE Dirham (AED)" },
  { code: "CAD", label: "Canadian Dollar (CAD)" },
  { code: "AUD", label: "Australian Dollar (AUD)" },
  { code: "SGD", label: "Singapore Dollar (SGD)" },
] as const;

export type DemoCurrencyCode = (typeof demoCurrencyOptions)[number]["code"];

export const demoFontFamilies = {
  arial: "Arial, Helvetica, sans-serif",
  verdana: "Verdana, Arial, sans-serif",
  georgia: 'Georgia, "Times New Roman", serif',
} as const;

export type DemoFontId = keyof typeof demoFontFamilies;

export const demoFontOptions: Array<{ id: DemoFontId; label: string }> = [
  { id: "arial", label: "Arial" },
  { id: "verdana", label: "Verdana" },
  { id: "georgia", label: "Georgia" },
];

export type DemoWorkspaceUser = {
  id: string;
  name: string;
  email: string;
  modules: string[];
  featurePaths?: string[];
};

export type SalesOutreachDefaults = {
  signature: string;
  sectionHeading: string;
  priceLabel: string;
  priceSuffix: string;
  currency: DemoCurrencyCode;
  amount: string;
  includesHeading: string;
  includesItems: string;
};

export type DemoSalesOutreachConfiguration = {
  headerImage: string;
  footerImage: string;
  defaults: SalesOutreachDefaults;
  documents: SalesOutreachDocument[];
};

export type DemoOrderTrackingStageDefinition = {
  id: string;
  name: string;
  sequence: number;
  defaultExpectedHours: number | null;
  enabled: boolean;
  required: boolean;
};

export type DemoLogin = DemoWorkspaceUser & {
  role: "Company admin" | "Employee";
  tenantIndex: number;
};

export type DemoTenantConfiguration = {
  users: DemoWorkspaceUser[];
  appearance: { accent: string; font: DemoFontId };
  currency: DemoCurrencyCode;
  salesOutreach: DemoSalesOutreachConfiguration;
  orderTrackingWorkflow: DemoOrderTrackingStageDefinition[];
  orderTrackingWorkflowVersion: number;
};

export type DemoWorkspaceConfiguration = Record<string, DemoTenantConfiguration>;

export const demoEmployee: DemoWorkspaceUser = {
  id: "demo-employee",
  name: "Mira Patel",
  email: "employee",
  modules: ["dashboard", "leads"],
};

export const demoPassword = "1234";

const defaultOrderTrackingWorkflow: DemoOrderTrackingStageDefinition[] = [
  { id: "courier-booking", name: "Courier Booking", sequence: 1, defaultExpectedHours: 4, enabled: true, required: true },
  { id: "device-handover", name: "Device Handover", sequence: 2, defaultExpectedHours: 8, enabled: true, required: true },
  { id: "customer-onboarding", name: "Customer Onboarding", sequence: 3, defaultExpectedHours: 24, enabled: true, required: true },
  { id: "product-received", name: "Product Received", sequence: 4, defaultExpectedHours: 72, enabled: true, required: true },
  { id: "training", name: "Training", sequence: 5, defaultExpectedHours: 24, enabled: true, required: true },
  { id: "feedback", name: "Feedback", sequence: 6, defaultExpectedHours: 48, enabled: true, required: true },
];

export function tenantConfigId(tenant: (typeof tenants)[number]) {
  return tenant.initials.toLowerCase();
}

export function demoAccountForTenant(
  username: string,
  tenantIndex: number,
  configuration: DemoWorkspaceConfiguration,
): DemoLogin | null {
  const tenant = tenants[tenantIndex];
  if (!tenant) return null;

  if (username === "admin")
    return {
      id: "demo-admin",
      name: "Aarav Shah",
      email: "admin",
      role: "Company admin",
      modules: tenant.modules,
      tenantIndex,
    };

  if (username === "employee" && tenantIndex === 0)
    return { ...demoEmployee, role: "Employee", tenantIndex };

  const user = configuration[tenantConfigId(tenant)]?.users.find(
    (item) => item.email.toLowerCase() === username,
  );
  return user ? { ...user, role: "Employee", tenantIndex } : null;
}

export function findDemoLogin(
  username: string,
  configuration: DemoWorkspaceConfiguration,
): DemoLogin | null {
  if (username === "admin" || username === "employee")
    return demoAccountForTenant(username, 0, configuration);

  for (const tenantIndex of tenants.keys()) {
    const account = demoAccountForTenant(username, tenantIndex, configuration);
    if (account) return account;
  }
  return null;
}

export function defaultWorkspaceConfiguration(): DemoWorkspaceConfiguration {
  return Object.fromEntries(
    tenants.map((tenant) => [
      tenantConfigId(tenant),
      {
        users: [],
        appearance: { accent: tenant.accent, font: "arial" },
        currency: "INR",
        salesOutreach: {
          headerImage: "",
          footerImage: "",
          defaults: {
            signature: "",
            sectionHeading: "Commercial details",
            priceLabel: "Product price",
            priceSuffix: "",
            currency: "INR",
            amount: "",
            includesHeading: "Included items",
            includesItems: "",
          },
          documents: [],
        },
        orderTrackingWorkflow: defaultOrderTrackingWorkflow.map((stage) => ({ ...stage })),
        orderTrackingWorkflowVersion: 1,
      },
    ]),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDemoFontId(value: unknown): value is DemoFontId {
  return typeof value === "string" && Object.hasOwn(demoFontFamilies, value);
}

function isDemoCurrencyCode(value: unknown): value is DemoCurrencyCode {
  return demoCurrencyOptions.some((option) => option.code === value);
}

// shortcut: letterhead stays in bounded demo localStorage; use private tenant file storage when the API is added.
function validLetterheadImage(value: unknown) {
  return typeof value === "string" &&
    value.length <= 650_000 &&
    /^data:image\/(?:webp|png|jpeg);base64,[\da-z+/=]+$/i.test(value)
    ? value
    : "";
}

function readSalesOutreachConfiguration(
  value: unknown,
  defaults: DemoSalesOutreachConfiguration,
): DemoSalesOutreachConfiguration {
  if (!isRecord(value)) return defaults;
  const storedDefaults = isRecord(value.defaults) ? value.defaults : {};
  const documents = Array.isArray(value.documents)
    ? value.documents.flatMap((candidate) =>
        isRecord(candidate) &&
        typeof candidate.id === "string" &&
        typeof candidate.label === "string" &&
        typeof candidate.description === "string" &&
        typeof candidate.url === "string" &&
        candidate.label.length <= 120 &&
        candidate.description.length <= 400 &&
        candidate.url.length <= 2048 &&
        /^https?:\/\//i.test(candidate.url)
          ? [
              {
                id: candidate.id.slice(0, 80),
                label: candidate.label,
                description: candidate.description,
                url: candidate.url,
              },
            ]
          : [],
      )
    : [];
  const text = (key: keyof SalesOutreachDefaults, maxLength = 300) =>
    typeof storedDefaults[key] === "string"
      ? (storedDefaults[key] as string).slice(0, maxLength)
      : defaults.defaults[key];

  return {
    headerImage: validLetterheadImage(value.headerImage),
    footerImage: validLetterheadImage(value.footerImage),
    defaults: {
      signature: text("signature", 1000),
      sectionHeading: text("sectionHeading"),
      priceLabel: text("priceLabel"),
      priceSuffix: text("priceSuffix", 80),
      currency: isDemoCurrencyCode(storedDefaults.currency)
        ? storedDefaults.currency
        : defaults.defaults.currency,
      amount: text("amount", 40),
      includesHeading: text("includesHeading"),
      includesItems: text("includesItems", 2000),
    },
    documents: documents.slice(0, 50),
  };
}

function readOrderTrackingWorkflow(value: unknown, defaults: DemoOrderTrackingStageDefinition[]) {
  if (!Array.isArray(value)) return defaults;
  const seen = new Set<string>();
  const stages = value.flatMap((candidate) => {
    if (
      !isRecord(candidate) ||
      typeof candidate.id !== "string" ||
      !/^[a-z0-9][a-z0-9-]{0,79}$/i.test(candidate.id) ||
      seen.has(candidate.id) ||
      typeof candidate.name !== "string" ||
      !candidate.name.trim() ||
      candidate.name.length > 80 ||
      typeof candidate.sequence !== "number" ||
      !Number.isInteger(candidate.sequence) ||
      candidate.sequence < 1 ||
      typeof candidate.enabled !== "boolean" ||
      typeof candidate.required !== "boolean" ||
      (candidate.defaultExpectedHours !== null &&
        (typeof candidate.defaultExpectedHours !== "number" ||
          !Number.isFinite(candidate.defaultExpectedHours) ||
          candidate.defaultExpectedHours <= 0 ||
          candidate.defaultExpectedHours > 8760))
    )
      return [];
    seen.add(candidate.id);
    const defaultStage = defaults.find((stage) => stage.id === candidate.id);
    const required = defaultStage?.required ?? candidate.required;
    return [{
      id: candidate.id,
      name: candidate.name.trim(),
      sequence: candidate.sequence,
      defaultExpectedHours: candidate.defaultExpectedHours,
      enabled: required || candidate.enabled,
      required,
    }];
  });
  if (!stages.length || !stages.some((stage) => stage.enabled)) return defaults;
  for (const stage of defaults) {
    if (stage.required && !seen.has(stage.id)) stages.push({ ...stage });
  }
  return stages.sort((left, right) => left.sequence - right.sequence)
    .slice(0, 20)
    .map((stage, index) => ({ ...stage, sequence: index + 1 }));
}

export function parseWorkspaceConfiguration(raw: string | null): DemoWorkspaceConfiguration {
  const defaults = defaultWorkspaceConfiguration();
  if (!raw) return defaults;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return defaults;

    return Object.fromEntries(
      tenants.map((tenant) => {
        const key = tenantConfigId(tenant);
        const stored = parsed[key];
        if (!isRecord(stored)) return [key, defaults[key]!];

        const storedAppearance = isRecord(stored.appearance) ? stored.appearance : {};
        const accent = storedAppearance.accent;
        const font = storedAppearance.font;
        const currency = stored.currency;
        const outreachDefault = defaults[key]!.salesOutreach;
        const workflowDefault = defaults[key]!.orderTrackingWorkflow;
        const users = Array.isArray(stored.users)
          ? stored.users.flatMap((candidate) => {
              if (
                !isRecord(candidate) ||
                typeof candidate.id !== "string" ||
                typeof candidate.name !== "string" ||
                typeof candidate.email !== "string" ||
                !Array.isArray(candidate.modules)
              )
                return [];
              const modules = candidate.modules.filter(
                (module): module is string =>
                  typeof module === "string" && tenant.modules.includes(module),
              );
              const featurePaths = Array.isArray(candidate.featurePaths)
                ? candidate.featurePaths.filter(
                    (featurePath): featurePath is string =>
                      typeof featurePath === "string" &&
                      groups.some(
                        (group) =>
                          !["admin", "settings"].includes(group.id) &&
                          group.items.some(
                            (item) =>
                              item.path === featurePath &&
                              tenant.modules.includes(item.moduleId ?? group.moduleId ?? group.id),
                          ),
                      ),
                  )
                : undefined;
              return [
                {
                  id: candidate.id,
                  name: candidate.name,
                  email: candidate.email,
                  modules,
                  ...(featurePaths ? { featurePaths } : {}),
                },
              ];
            })
          : [];

        return [
          key,
          {
            users,
            appearance: {
              accent:
                typeof accent === "string" && /^#[\da-f]{6}$/i.test(accent)
                  ? accent
                  : tenant.accent,
              font: isDemoFontId(font) ? font : "arial",
            },
            currency: isDemoCurrencyCode(currency) ? currency : "INR",
            salesOutreach: readSalesOutreachConfiguration(stored.salesOutreach, outreachDefault),
            orderTrackingWorkflow: readOrderTrackingWorkflow(stored.orderTrackingWorkflow, workflowDefault),
            orderTrackingWorkflowVersion:
              typeof stored.orderTrackingWorkflowVersion === "number" &&
              Number.isInteger(stored.orderTrackingWorkflowVersion) &&
              stored.orderTrackingWorkflowVersion > 0
                ? stored.orderTrackingWorkflowVersion
                : defaults[key]!.orderTrackingWorkflowVersion,
          },
        ];
      }),
    );
  } catch {
    return defaults;
  }
}
