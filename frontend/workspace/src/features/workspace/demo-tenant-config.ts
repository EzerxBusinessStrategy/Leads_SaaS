import { tenants } from "./mock-data";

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
};

export type DemoLogin = DemoWorkspaceUser & {
  role: "Company admin" | "Employee";
  tenantIndex: number;
};

export type DemoTenantConfiguration = {
  users: DemoWorkspaceUser[];
  appearance: { accent: string; font: DemoFontId };
  currency: DemoCurrencyCode;
};

export type DemoWorkspaceConfiguration = Record<string, DemoTenantConfiguration>;

export const demoEmployee: DemoWorkspaceUser = {
  id: "demo-employee",
  name: "Mira Patel",
  email: "employee",
  modules: ["dashboard", "leads"],
};

export const demoPassword = "1234";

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
      { users: [], appearance: { accent: tenant.accent, font: "arial" }, currency: "INR" },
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
              return [
                {
                  id: candidate.id,
                  name: candidate.name,
                  email: candidate.email,
                  modules,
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
          },
        ];
      }),
    );
  } catch {
    return defaults;
  }
}
