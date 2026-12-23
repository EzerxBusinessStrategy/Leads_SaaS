import { tenantWorkspaceModules } from "@crms/utils";
import { tenants, type SalesOutreachDocument } from "./mock-data";
import {
  defaultTenantAppearance,
  parseTenantAppearance,
  type TenantAppearance,
} from "./appearance-theme";

export const demoTenantConfigStorageKey = "crms-workspace-tenant-config-v1";
const knownModuleIds = new Set(tenantWorkspaceModules.map((module) => module.id));
const knownFeaturePaths = new Set(tenantWorkspaceModules.flatMap((module) => module.features.map((feature) => feature.path)));

const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const commonCurrencyCodes = ["INR", "USD", "EUR", "GBP", "AED", "CAD", "AUD", "SGD"];
const commonCurrencyCodeSet = new Set(commonCurrencyCodes);
const currencyOption = (code: string) => ({
  code,
  label: `${currencyNames.of(code) ?? code} (${code})`,
});

export const demoCurrencyOptions = [
  ...commonCurrencyCodes.map(currencyOption),
  ...Intl.supportedValuesOf("currency")
    .filter((code) => !commonCurrencyCodeSet.has(code))
    .map(currencyOption),
];

export type DemoCurrencyCode = (typeof demoCurrencyOptions)[number]["code"];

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

export const orderTrackingWorkflowTemplates = {
  "general-business": { name: "General Business", stages: ["Order Confirmation", "Processing", "Fulfillment", "Delivery / Handover", "Customer Acceptance", "Closure"] },
  "medical-devices": { name: "Medical Devices", stages: ["Courier Booking", "Device Handover", "Customer Onboarding", "Product Received", "Training", "Feedback"] },
  manufacturing: { name: "Manufacturing", stages: ["Order Confirmation", "Production", "Quality Check", "Packaging", "Dispatch", "Delivery"] },
  "wholesale-distribution": { name: "Wholesale & Distribution", stages: ["Order Confirmation", "Stock Allocation", "Packing", "Dispatch", "Delivery"] },
  "professional-services": { name: "Professional Services", stages: ["Order Confirmation", "Requirement Collection", "Service Execution", "Review", "Client Acceptance", "Closure"] },
  "software-it": { name: "Software & IT Services", stages: ["Order Confirmation", "Account Setup", "Implementation", "Testing", "Go Live", "Closure"] },
  "retail-ecommerce": { name: "Retail & E-commerce", stages: ["Order Confirmed", "Processing", "Packed", "Shipped", "Delivered"] },
  custom: { name: "Custom Workflow", stages: [] },
} as const;
export type OrderTrackingWorkflowTemplate = keyof typeof orderTrackingWorkflowTemplates;

export type DemoLogin = DemoWorkspaceUser & {
  role: "Company admin" | "Employee";
  tenantIndex: number;
};

export type DemoTenantConfiguration = {
  users: DemoWorkspaceUser[];
  appearance: TenantAppearance;
  organization: { subdomain: string; email: string; region: string };
  currency: DemoCurrencyCode;
  salesOutreach: DemoSalesOutreachConfiguration;
  orderTrackingWorkflow: DemoOrderTrackingStageDefinition[];
  orderTrackingTemplate: OrderTrackingWorkflowTemplate;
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
  ...orderTrackingWorkflowTemplates["general-business"].stages.map((name, index) => ({
    id: "general-business-" + (index + 1),
    name, sequence: index + 1, defaultExpectedHours: null, enabled: true, required: true,
  })),
];

const legacyOrderTrackingStageNames: Record<string, string> = {
  "courier-booking": "Courier Booking",
  "device-handover": "Device Handover",
  "customer-onboarding": "Customer Onboarding",
  "product-received": "Product Received",
  training: "Training",
  feedback: "Feedback",
};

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
        appearance: defaultTenantAppearance(tenant.name, tenant.accent),
        organization: {
          subdomain: `${tenant.name.toLowerCase().replaceAll(" ", "-")}.crms.demo`,
          email: "hello@example.demo",
          region: "India",
        },
        currency: "INR",
        salesOutreach: neutralSalesOutreachConfiguration(),

        orderTrackingWorkflow: defaultOrderTrackingWorkflow.map((stage) => ({ ...stage })),
        orderTrackingTemplate: "general-business",
        orderTrackingWorkflowVersion: 1,
      },
    ]),
  );
}

/** The neutral starting point for sales outreach; a company's saved settings are layered over it. */
export function neutralSalesOutreachConfiguration(): DemoSalesOutreachConfiguration {
  return {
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
  };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
    const required = candidate.required;
    const storedName = candidate.name.trim();
    const legacyIndex = ["courier-booking", "device-handover", "customer-onboarding", "product-received", "training", "feedback"].indexOf(candidate.id);
    const migratedLegacyStage = legacyIndex >= 0 && defaults[legacyIndex];
    return [{
      id: migratedLegacyStage ? defaults[legacyIndex]!.id : candidate.id,
      name: storedName === legacyOrderTrackingStageNames[candidate.id]
        ? defaults[legacyIndex]?.name ?? defaultStage?.name ?? storedName
        : storedName,
      sequence: candidate.sequence,
      defaultExpectedHours: candidate.defaultExpectedHours,
      enabled: candidate.enabled,
      required,
    }];
  });
  if (!stages.length || !stages.some((stage) => stage.enabled && stage.required)) return defaults;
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
        const appearanceDefaults = defaultTenantAppearance(tenant.name, tenant.accent);
        const legacyFont =
          typeof storedAppearance.font === "string"
            ? ({
                arial: "Arial",
                verdana: "Verdana",
                georgia: "Georgia",
              }[storedAppearance.font.toLowerCase()] ?? storedAppearance.font)
            : undefined;
        const currency = stored.currency;
        const storedOrganization = isRecord(stored.organization) ? stored.organization : {};
        const organizationDefaults = defaults[key]!.organization;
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
                  typeof module === "string" && knownModuleIds.has(module),
              );
              const featurePaths = Array.isArray(candidate.featurePaths)
                ? candidate.featurePaths.filter(
                    (featurePath): featurePath is string =>
                      typeof featurePath === "string" &&
                      knownFeaturePaths.has(featurePath),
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
            appearance: parseTenantAppearance(
              {
                ...storedAppearance,
                primaryColor: storedAppearance.primaryColor ?? storedAppearance.accent,
                accentColor: storedAppearance.accentColor ?? storedAppearance.accent,
                fontFamily: storedAppearance.fontFamily ?? legacyFont,
              },
              appearanceDefaults,
            ),
            currency: isDemoCurrencyCode(currency) ? currency : "INR",
            organization: {
              subdomain: typeof storedOrganization.subdomain === "string" ? storedOrganization.subdomain.slice(0, 253) : organizationDefaults.subdomain,
              email: typeof storedOrganization.email === "string" ? storedOrganization.email.slice(0, 254) : organizationDefaults.email,
              region: typeof storedOrganization.region === "string" && ["India", "United Arab Emirates", "United Kingdom"].includes(storedOrganization.region) ? storedOrganization.region : organizationDefaults.region,
            },
            salesOutreach: readSalesOutreachConfiguration(stored.salesOutreach, outreachDefault),
            orderTrackingWorkflow: readOrderTrackingWorkflow(stored.orderTrackingWorkflow, workflowDefault),
            orderTrackingTemplate: typeof stored.orderTrackingTemplate === "string" && Object.hasOwn(orderTrackingWorkflowTemplates, stored.orderTrackingTemplate)
              ? stored.orderTrackingTemplate as OrderTrackingWorkflowTemplate
              : defaults[key]!.orderTrackingTemplate,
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
