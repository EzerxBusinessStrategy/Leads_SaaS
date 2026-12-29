import { tenantFeaturePaths } from "../platform-dashboard/tenant-entitlements.js";
import { readPaging } from "./invoicing-input.js";
import { isCalendarDate } from "./tenant-input.js";
import { activityModules, type ActivityModule } from "./tenant-admin-records.js";

const featurePathSet = new Set<string>(tenantFeaturePaths);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const alwaysGranted = ["/dashboard", "/settings/profile", "/support", "/complaints"] as const;

export type EmployeeCreateInput = {
  name: string;
  email: string;
  password: string;
  featurePaths: string[];
};

export function isUuid(value: string) {
  return uuidPattern.test(value);
}

export function readEmployeeCreate(body: Record<string, unknown>, companyPaths: string[]): EmployeeCreateInput | string {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name || name.length > 100) return "Enter the user's name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return "Enter a valid work email.";
  if (password.length < 12 || password.length > 1024) return "Use a password of at least 12 characters.";
  const featurePaths = readEmployeeFeaturePaths(body.featurePaths, companyPaths);
  if (typeof featurePaths === "string") return featurePaths;
  return { name, email, password, featurePaths };
}

export function readEmployeeAccess(body: Record<string, unknown>, companyPaths: string[]): string[] | string {
  return readEmployeeFeaturePaths(body.featurePaths, companyPaths);
}

export function readEmployeeFeaturePaths(value: unknown, companyPaths: string[]): string[] | string {
  if (!Array.isArray(value)) return "Choose the pages this user can open.";
  const company = new Set(companyPaths);
  const selected = new Set<string>();
  for (const path of alwaysGranted) {
    if (company.has(path)) selected.add(path);
  }
  for (const path of value) {
    if (typeof path !== "string" || !featurePathSet.has(path)) return "Choose only known workspace pages.";
    if (path.startsWith("/admin/") || (path.startsWith("/settings/") && path !== "/settings/profile")) {
      return "Employees cannot be given administration or company settings pages.";
    }
    if (!company.has(path)) return "Choose only pages granted to this company.";
    selected.add(path);
  }
  return [...selected];
}

export type SignatureCreateInput = {
  label: string;
  fileName: string;
  pngBase64: string;
  isDefault: boolean;
};

export function readSignatureCreate(body: Record<string, unknown>): SignatureCreateInput | string {
  const label = typeof body.label === "string" ? body.label.trim() : "";
  const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
  const raw = typeof body.pngBase64 === "string" ? body.pngBase64.trim() : "";
  if (!label || label.length > 80) return "Enter a signature label.";
  if (!fileName || fileName.length > 180 || !fileName.toLowerCase().endsWith(".png")) {
    return "Choose a PNG file.";
  }
  const encoded = raw.startsWith("data:image/png;base64,") ? raw.slice("data:image/png;base64,".length) : raw;
  const pngBase64 = encoded.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(pngBase64) || pngBase64.length % 4 !== 0) {
    return "The PNG could not be read.";
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(pngBase64, "base64");
  } catch {
    return "The PNG could not be read.";
  }
  if (bytes.length < 8 || bytes.length > 2 * 1024 * 1024) return "The PNG must be 2 MB or smaller.";
  if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return "Choose a PNG file.";
  return {
    label,
    fileName,
    pngBase64,
    isDefault: body.isDefault === true,
  };
}

export type ActivityLogFilters = {
  search?: string;
  actor?: string;
  module?: ActivityModule;
  action?: string;
  from?: string;
  to?: string;
  timezone?: string;
  limit: number;
  offset: number;
};

export type ApiLogFilters = {
  search?: string;
  actor?: string;
  method?: string;
  status?: string;
  from?: string;
  to?: string;
  timezone?: string;
  limit: number;
  offset: number;
};

const apiLogMethods = new Set(["GET", "POST", "PATCH", "PUT", "DELETE"]);
const apiLogStatusPattern = /^(success|error|4xx|5xx|[1-5][0-9][0-9])$/;

const timezonePattern = /^[A-Za-z0-9_+\-/]{1,64}$/;

export function readActivityLogFilters(query: Record<string, unknown>): ActivityLogFilters | string {
  const paging = readPaging(query, 25, 100);
  if (typeof paging === "string") return paging;
  const search = optionalQueryText(query.q, 80);
  if (search === null) return "Enter a shorter search.";
  const actor = optionalQueryText(query.actor, 160);
  if (actor === null) return "Choose a valid user.";
  const action = optionalQueryText(query.action, 80);
  if (action === null) return "Choose a valid activity.";
  const moduleName = optionalQueryText(query.module, 40);
  if (moduleName === null) return "Choose a valid module.";
  if (moduleName && !activityModules.includes(moduleName as ActivityModule)) return "Choose a valid module.";
  const from = optionalQueryText(query.from, 10);
  if (from === null || (from !== undefined && from !== "" && !isCalendarDate(from))) return "Choose a valid start date.";
  const to = optionalQueryText(query.to, 10);
  if (to === null || (to !== undefined && to !== "" && !isCalendarDate(to))) return "Choose a valid end date.";
  if (from && to && from > to) return "The start date must be on or before the end date.";
  const timezone = optionalQueryText(query.timezone, 64);
  if (timezone === null || (timezone !== undefined && timezone !== "" && !timezonePattern.test(timezone))) {
    return "Choose a valid time zone.";
  }
  return {
    ...(search ? { search } : {}),
    ...(actor ? { actor } : {}),
    ...(moduleName ? { module: moduleName as ActivityModule } : {}),
    ...(action ? { action } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(timezone ? { timezone } : {}),
    limit: paging.limit,
    offset: paging.offset,
  };
}

export function readApiLogFilters(query: Record<string, unknown>): ApiLogFilters | string {
  const paging = readPaging(query, 25, 100);
  if (typeof paging === "string") return paging;
  const search = optionalQueryText(query.q, 80);
  if (search === null) return "Enter a shorter search.";
  const actor = optionalQueryText(query.actor, 160);
  if (actor === null) return "Choose a valid user.";
  const method = optionalQueryText(query.method, 8);
  if (method === null) return "Choose a valid method.";
  const normalizedMethod = method?.toUpperCase();
  if (normalizedMethod && !apiLogMethods.has(normalizedMethod)) return "Choose a valid method.";
  const status = optionalQueryText(query.status, 8);
  if (status === null) return "Choose a valid status.";
  const normalizedStatus = status?.toLowerCase();
  if (normalizedStatus && !apiLogStatusPattern.test(normalizedStatus)) return "Choose a valid status.";
  const from = optionalQueryText(query.from, 10);
  if (from === null || (from !== undefined && from !== "" && !isCalendarDate(from))) return "Choose a valid start date.";
  const to = optionalQueryText(query.to, 10);
  if (to === null || (to !== undefined && to !== "" && !isCalendarDate(to))) return "Choose a valid end date.";
  if (from && to && from > to) return "The start date must be on or before the end date.";
  const timezone = optionalQueryText(query.timezone, 64);
  if (timezone === null || (timezone !== undefined && timezone !== "" && !timezonePattern.test(timezone))) {
    return "Choose a valid time zone.";
  }
  return {
    ...(search ? { search } : {}),
    ...(actor ? { actor } : {}),
    ...(normalizedMethod ? { method: normalizedMethod } : {}),
    ...(normalizedStatus ? { status: normalizedStatus } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(timezone ? { timezone } : {}),
    limit: paging.limit,
    offset: paging.offset,
  };
}

function optionalQueryText(value: unknown, max: number): string | undefined | null {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return undefined;
  return text.length <= max ? text : null;
}
