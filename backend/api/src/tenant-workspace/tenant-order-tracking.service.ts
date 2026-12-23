import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { readEligibleFilters } from "./e-waybill-input.js";
import { readPaging } from "./invoicing-input.js";
import {
  isOrderCode,
  isQuotationCode,
  isStageKey,
  readOrderCreate,
  readOrderTrackingFilters,
  readOrderTrackingPaging,
  readOrderUpdate,
  readStageUpdate,
  readWorkflowSave,
} from "./order-tracking-input.js";
import {
  parseEligibleOrderQuotations,
  parseOrderPage,
  parseOrderPrefill,
  parseOrderWorkflow,
  parseTenantOrderDetail,
} from "./order-tracking-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const knownFailures = {
  quotation_not_accepted: "Only an accepted quotation can become an order.",
  quotation_incomplete: "The quotation needs a lead and amounts before an order can be created.",
  quotation_required: "This order is not linked to a quotation.",
  order_exists: "This quotation already has an order.",
  order_not_fulfilled: "Record the order as dispatched or received before generating the invoice.",
  invoice_exists: "This order already has a tax invoice.",
  invoice_missing: "Generate the tax invoice before marking it sent.",
  invalid_invoice_settings: "Choose whether invoices are generated automatically.",
  invalid_order_date: "Choose an order date that is not in the future.",
  invalid_order_stages: "Check the workflow stages and their expected hours.",
  invalid_workflow:
    "Check the workflow: every stage needs a unique name, at least one enabled stage must be required, and expected hours must be above zero.",
  invalid_stage_update: "Check the stage details and try again.",
  invalid_stage_times: "Enter the start and completion times for this status. Completion cannot be before the start.",
  stage_time_in_future: "Start and completion times cannot be in the future.",
  previous_stage_incomplete: "Complete or skip the earlier stages first.",
  stage_required: "A required stage cannot be skipped.",
  invalid_stage_transition: "Only a pending optional stage can be skipped.",
  reopen_confirmation_required:
    "Later stages have already progressed. Confirm that you want to move this stage back.",
};

/** Order tracking belongs to the operations module, like challans, e-invoices and e-way bills. */
@Injectable()
export class TenantOrderTrackingService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known: knownFailures });
  }

  async list(token: string, query: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations");
    const filters = readOrderTrackingFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readOrderTrackingPaging(query);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_order_tracking_query", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "Order tracking is unavailable.");
    const page = parseOrderPage(data);
    if (!page) throw new ServiceUnavailableException("Order tracking is unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  /** Accepted quotations that do not have an order yet. */
  async listEligibleQuotations(token: string, query: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations");
    const filters = readEligibleFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 20, 50);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_order_tracking_eligible_quotations", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "Quotations are unavailable.");
    const page = parseEligibleOrderQuotations(data);
    if (!page) throw new ServiceUnavailableException("Quotations are unavailable.");
    return { ...page, limit: paging.limit, offset: paging.offset };
  }

  /** Order form data read from the accepted quotation and the saved workflow. */
  async prefill(token: string, quotationCode: string) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations");
    if (!isQuotationCode(quotationCode)) throw new NotFoundException("Quotation not found.");
    const { data, error } = await adminClient().rpc("tenant_order_tracking_prefill_quotation", {
      p_tenant_id: session.tenantId,
      p_quotation_code: quotationCode,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The quotation details are unavailable.");
    if (data === null) throw new NotFoundException("Quotation not found.");
    const prefill = parseOrderPrefill(data);
    if (!prefill) throw new ServiceUnavailableException("The quotation details are unavailable.");
    return prefill;
  }

  async get(token: string, code: string) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations");
    if (!isOrderCode(code)) throw new NotFoundException("Order not found.");
    const { data, error } = await adminClient().rpc("tenant_order_tracking_get", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The order is unavailable.");
    if (data === null) throw new NotFoundException("Order not found.");
    const order = parseTenantOrderDetail(data);
    if (!order) throw new ServiceUnavailableException("The order is unavailable.");
    return order;
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations", "write");
    const input = readOrderCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_order_tracking_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payload: input,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The order could not be saved.");
    if (data === null) throw new NotFoundException("Quotation not found.");
    const order = parseTenantOrderDetail(data);
    if (!order) throw new ServiceUnavailableException("The order could not be saved.");
    return order;
  }

  async updateOrder(token: string, code: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations", "write");
    if (!isOrderCode(code)) throw new NotFoundException("Order not found.");
    const input = readOrderUpdate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_order_tracking_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_payload: input,
      p_actor: session.adminName,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The order could not be saved.");
    if (data === null) throw new NotFoundException("Order not found.");
    const order = parseTenantOrderDetail(data);
    if (!order) throw new ServiceUnavailableException("The order could not be saved.");
    return order;
  }

  async updateStage(token: string, code: string, stageKey: string, body: Record<string, unknown>) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "operations", "write");
    if (!isOrderCode(code) || !isStageKey(stageKey)) throw new NotFoundException("Order stage not found.");
    const input = readStageUpdate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_order_tracking_stage_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_stage_key: stageKey,
      p_payload: input,
      p_actor: session.adminName,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The stage could not be saved.");
    if (data === null) throw new NotFoundException("Order stage not found.");
    const order = parseTenantOrderDetail(data);
    if (!order) throw new ServiceUnavailableException("The stage could not be saved.");
    return order;
  }

  async getWorkflow(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const { data, error } = await adminClient().rpc("tenant_order_tracking_workflow_get", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "The order workflow is unavailable.");
    const workflow = parseOrderWorkflow(data);
    if (!workflow) throw new ServiceUnavailableException("The order workflow is unavailable.");
    return workflow;
  }

  async saveWorkflow(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    const input = readWorkflowSave(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_order_tracking_workflow_save", {
      p_tenant_id: session.tenantId,
      p_template: input.template,
      p_stages: input.stages,
      p_actor: session.adminEmail,
    });
    if (error) this.fail(error, "The order workflow could not be saved.");
    const workflow = parseOrderWorkflow(data);
    if (!workflow) throw new ServiceUnavailableException("The order workflow could not be saved.");
    return workflow;
  }

  async getInvoiceSettings(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "operations");
    const { data, error } = await adminClient().rpc("tenant_order_invoice_settings_get", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Invoice settings are unavailable.");
    const record = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    if (!record || typeof record.autoGenerate !== "boolean") {
      throw new ServiceUnavailableException("Invoice settings are unavailable.");
    }
    return {
      autoGenerate: record.autoGenerate,
      updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : null,
      updatedBy: typeof record.updatedBy === "string" ? record.updatedBy : "",
    };
  }

  async saveInvoiceSettings(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "operations", "write");
    if (typeof body.autoGenerate !== "boolean") throw new BadRequestException("Choose whether invoices are generated automatically.");
    const { data, error } = await adminClient().rpc("tenant_order_invoice_settings_save", {
      p_tenant_id: session.tenantId,
      p_auto_generate: body.autoGenerate,
      p_actor: session.adminEmail,
    });
    if (error) this.fail(error, "Invoice settings could not be saved.");
    const record = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    if (!record || typeof record.autoGenerate !== "boolean") {
      throw new ServiceUnavailableException("Invoice settings could not be saved.");
    }
    return {
      autoGenerate: record.autoGenerate,
      updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : null,
      updatedBy: typeof record.updatedBy === "string" ? record.updatedBy : "",
    };
  }

  async listEligibleInvoiceOrders(token: string, query: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    const filters = readEligibleFilters(query);
    if (typeof filters === "string") throw new BadRequestException(filters);
    const paging = readPaging(query, 20, 50);
    if (typeof paging === "string") throw new BadRequestException(paging);
    const { data, error } = await adminClient().rpc("tenant_order_invoice_eligible", {
      p_tenant_id: session.tenantId,
      p_filters: filters,
      p_limit: paging.limit,
      p_offset: paging.offset,
    });
    if (error) this.fail(error, "Orders ready for invoicing are unavailable.");
    return data;
  }

  async prefillInvoice(token: string, orderCode: string) {
    const { session } = await this.auth.workspaceAccess(token, "sales-documents");
    if (!isOrderCode(orderCode)) throw new NotFoundException("Order not found.");
    const { data, error } = await adminClient().rpc("tenant_order_invoice_prefill", {
      p_tenant_id: session.tenantId,
      p_order_code: orderCode,
    });
    if (error) this.fail(error, "The order details are unavailable.");
    if (data === null) throw new NotFoundException("Order not found.");
    return data;
  }

  async generateInvoice(token: string, orderCode: string) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isOrderCode(orderCode)) throw new NotFoundException("Order not found.");
    const { data, error } = await adminClient().rpc("tenant_order_invoice_generate", {
      p_tenant_id: session.tenantId,
      p_order_code: orderCode,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The tax invoice could not be generated.");
    if (data === null) throw new NotFoundException("Order not found.");
    const order = parseTenantOrderDetail(data);
    if (!order) throw new ServiceUnavailableException("The tax invoice could not be generated.");
    return order;
  }

  async markInvoiceSent(token: string, orderCode: string) {
    const { session, workspace } = await this.auth.workspaceAccess(token, "sales-documents", "write");
    if (!isOrderCode(orderCode)) throw new NotFoundException("Order not found.");
    const { data, error } = await adminClient().rpc("tenant_order_invoice_mark_sent", {
      p_tenant_id: session.tenantId,
      p_order_code: orderCode,
      p_actor: session.adminName,
      p_timezone: workspace.defaults.timezone,
    });
    if (error) this.fail(error, "The invoice send status could not be saved.");
    if (data === null) throw new NotFoundException("Order not found.");
    const order = parseTenantOrderDetail(data);
    if (!order) throw new ServiceUnavailableException("The invoice send status could not be saved.");
    return order;
  }
}
