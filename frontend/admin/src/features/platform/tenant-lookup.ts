export type TenantBillingLookupOption = {
  id: string;
  name: string;
  slug: string;
  tenantCode: string;
  subscriptionCode: string;
  plan: string;
};

export function tenantLookupMatches(tenant: TenantBillingLookupOption, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [tenant.name, tenant.slug, tenant.tenantCode, tenant.subscriptionCode, tenant.plan]
    .some((value) => value.toLowerCase().includes(needle));
}

export function filterTenantLookupOptions(tenants: TenantBillingLookupOption[], query: string) {
  return tenants.filter((tenant) => tenantLookupMatches(tenant, query));
}
