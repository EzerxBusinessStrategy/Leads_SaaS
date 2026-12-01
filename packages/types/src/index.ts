export type TenantId = string & { readonly __brand: "TenantId" };

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
