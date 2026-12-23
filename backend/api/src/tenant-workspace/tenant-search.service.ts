import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { adminClient } from "./tenant-rpc.js";
import { catalogHits } from "./workspace-search-catalog.js";
import { readWorkspaceSearchQuery, workspaceSearchQueryError } from "./workspace-search-input.js";
import { rankSearchHits, type SearchHit } from "./workspace-search-rank.js";
import {
  challanHits,
  eInvoiceHits,
  eWaybillHits,
  leadHits,
  orderHits,
  outreachHits,
  paymentHits,
  proformaHits,
  quotationHits,
  taxInvoiceHits,
} from "./workspace-search-records.js";

const perSourceLimit = 8;
const resultLimit = 20;

type Source = {
  moduleId: string;
  load: () => Promise<Array<Omit<SearchHit, "score">>>;
};

@Injectable()
export class TenantSearchService {
  constructor(private readonly auth: TenantAuthService) {}

  async search(token: string, query: Record<string, unknown>) {
    const error = workspaceSearchQueryError(query);
    if (error) throw new BadRequestException(error);
    const q = readWorkspaceSearchQuery(query);
    const { session, moduleIds, workspace } = await this.auth.workspaceAccess(token);
    const timezone = workspace.defaults.timezone;
    const client = adminClient();
    const tenantId = session.tenantId;

    const sources: Source[] = [];
    if (moduleIds.includes("leads")) {
      sources.push({
        moduleId: "leads",
        load: async () => {
          const { data, error: rpcError } = await client.rpc("tenant_leads_list", { p_tenant_id: tenantId });
          if (rpcError) throw rpcError;
          return leadHits(data);
        },
      });
    }
    if (moduleIds.includes("finance")) {
      sources.push({
        moduleId: "finance",
        load: async () => {
          const { data, error: rpcError } = await client.rpc("tenant_payments_list", { p_tenant_id: tenantId });
          if (rpcError) throw rpcError;
          return paymentHits(data);
        },
      });
    }
    if (moduleIds.includes("sales-documents")) {
      sources.push(
        {
          moduleId: "sales-documents",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_quotations_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q },
              p_limit: perSourceLimit,
              p_offset: 0,
              p_timezone: timezone,
            });
            if (rpcError) throw rpcError;
            return quotationHits(data);
          },
        },
        {
          moduleId: "sales-documents",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_proformas_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q },
              p_limit: perSourceLimit,
              p_offset: 0,
            });
            if (rpcError) throw rpcError;
            return proformaHits(data);
          },
        },
        {
          moduleId: "sales-documents",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_outreach_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q },
              p_limit: perSourceLimit,
              p_offset: 0,
            });
            if (rpcError) throw rpcError;
            return outreachHits(data);
          },
        },
        {
          moduleId: "sales-documents",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_tax_invoices_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q, timezone },
              p_limit: perSourceLimit,
              p_offset: 0,
            });
            if (rpcError) throw rpcError;
            return taxInvoiceHits(data);
          },
        },
      );
    }
    if (moduleIds.includes("operations")) {
      sources.push(
        {
          moduleId: "operations",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_e_invoices_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q, timezone },
              p_limit: perSourceLimit,
              p_offset: 0,
            });
            if (rpcError) throw rpcError;
            return eInvoiceHits(data);
          },
        },
        {
          moduleId: "operations",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_e_waybills_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q, timezone },
              p_limit: perSourceLimit,
              p_offset: 0,
            });
            if (rpcError) throw rpcError;
            return eWaybillHits(data);
          },
        },
        {
          moduleId: "operations",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_delivery_challans_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q },
              p_limit: perSourceLimit,
              p_offset: 0,
            });
            if (rpcError) throw rpcError;
            return challanHits(data);
          },
        },
        {
          moduleId: "operations",
          load: async () => {
            const { data, error: rpcError } = await client.rpc("tenant_order_tracking_query", {
              p_tenant_id: tenantId,
              p_filters: { search: q },
              p_limit: perSourceLimit,
              p_offset: 0,
              p_timezone: timezone,
            });
            if (rpcError) throw rpcError;
            return orderHits(data);
          },
        },
      );
    }

    const settled = await Promise.all(
      sources.map(async (source) => {
        try {
          return { ok: true as const, hits: await source.load() };
        } catch {
          return { ok: false as const, hits: [] as Array<Omit<SearchHit, "score">> };
        }
      }),
    );
    const recordHits = settled.flatMap((item) => item.hits);
    const pages = catalogHits(moduleIds);
    const pageMatches = rankSearchHits(q, pages, resultLimit);
    if (sources.length > 0 && settled.every((item) => !item.ok) && pageMatches.length === 0) {
      throw new ServiceUnavailableException("Workspace search is unavailable.");
    }

    const ranked = rankSearchHits(q, [...pages, ...recordHits], resultLimit).map((hit) => ({
      kind: hit.kind,
      title: hit.title,
      subtitle: hit.subtitle,
      code: hit.kind === "page" || hit.kind === "setting" ? "" : hit.code,
      href: hit.href,
    }));
    return { query: q, results: ranked };
  }
}
