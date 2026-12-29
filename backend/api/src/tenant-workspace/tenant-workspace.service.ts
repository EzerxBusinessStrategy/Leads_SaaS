import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";
import {
  readDashboardFilters,
  readLeadCreate,
  readLeadPatch,
  readPaymentCreate,
  readPaymentPatch,
} from "./tenant-input.js";
import {
  parseDashboardSummary,
  parseTenantLead,
  parseTenantLeadList,
  parseTenantPayment,
  parseTenantPaymentList,
} from "./tenant-records.js";
import { parseLeadPipeline } from "./appearance-records.js";

const leadCodePattern = /^LD-\d{1,12}$/;
const paymentCodePattern = /^PAY-\d{1,12}$/;
const paymentFailureMessages = {
  exceeds_outstanding: "This payment is more than the amount still outstanding on the tax invoice.",
  invoice_lead_mismatch: "The selected lead does not match the lead on the tax invoice.",
};

@Injectable()
export class TenantWorkspaceService {
  constructor(private readonly auth: TenantAuthService) {}

  private admin() {
    return adminClient();
  }

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: paymentFailureMessages });
  }

  async dashboard(token: string, query: Record<string, unknown>) {
    const { session, moduleIds } = await this.auth.workspaceAccess(token);
    const filters = readDashboardFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const { data, error } = await this.admin().rpc("tenant_dashboard_summary", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_viewer_ref: session.adminEmail,
      p_include_leads: moduleIds.includes("leads"),
      p_include_payments: moduleIds.includes("finance"),
      p_include_team: true,
    });
    if (error) this.fail(error, "The dashboard is unavailable.");
    const summary = parseDashboardSummary(data);
    if (!summary) throw new ServiceUnavailableException("The dashboard is unavailable.");
    return summary;
  }

  async listLeads(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "leads");
    const { data, error } = await this.admin().rpc("tenant_leads_list", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Leads are unavailable.");
    const leads = parseTenantLeadList(data);
    if (!leads) throw new ServiceUnavailableException("Leads are unavailable.");
    return { leads };
  }

  async createLead(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "leads", "write");
    const input = readLeadCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await this.admin().rpc("tenant_lead_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_lead: input,
    });
    if (error) this.fail(error, "The lead could not be saved.");
    const lead = parseTenantLead(data);
    if (!lead) throw new ServiceUnavailableException("The lead could not be saved.");
    return lead;
  }

  async updateLead(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "leads", "write");
    if (!leadCodePattern.test(code)) throw new NotFoundException("Lead not found.");
    const patch = readLeadPatch(body);
    if (typeof patch === "string") throw new BadRequestException(patch);
    if (patch.status) {
      const pipeline = await this.admin().rpc("tenant_lead_pipeline_get", { p_tenant_id: session.tenantId });
      const stages = pipeline.error ? null : parseLeadPipeline(pipeline.data)?.stages;
      if (stages && !stages.includes(patch.status)) {
        throw new BadRequestException("Choose a lead stage from this company's pipeline.");
      }
    }
    const { data, error } = await this.admin().rpc("tenant_lead_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_patch: patch,
    });
    if (error) this.fail(error, "The lead could not be saved.");
    if (data === null) throw new NotFoundException("Lead not found.");
    const lead = parseTenantLead(data);
    if (!lead) throw new ServiceUnavailableException("The lead could not be saved.");
    return lead;
  }

  async listPayments(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "finance");
    const { data, error } = await this.admin().rpc("tenant_payments_list", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Payments are unavailable.");
    const payments = parseTenantPaymentList(data);
    if (!payments) throw new ServiceUnavailableException("Payments are unavailable.");
    return { payments };
  }

  async createPayment(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "finance", "write");
    const input = readPaymentCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await this.admin().rpc("tenant_payment_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payment: input,
    });
    if (error) this.fail(error, "The payment could not be saved.");
    const payment = parseTenantPayment(data);
    if (!payment) throw new ServiceUnavailableException("The payment could not be saved.");
    return payment;
  }

  async updatePayment(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "finance", "write");
    if (!paymentCodePattern.test(code)) throw new NotFoundException("Payment not found.");
    const patch = readPaymentPatch(body);
    if (typeof patch === "string") throw new BadRequestException(patch);
    const { data, error } = await this.admin().rpc("tenant_payment_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_patch: patch,
    });
    if (error) this.fail(error, "The payment could not be saved.");
    if (data === null) throw new NotFoundException("Payment not found.");
    const payment = parseTenantPayment(data);
    if (!payment) throw new ServiceUnavailableException("The payment could not be saved.");
    return payment;
  }
}
