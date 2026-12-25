import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  isAccountCode,
  isCatalogCode,
  isContactCode,
  readAccountCreate,
  readAccountPatch,
  readCatalogCreate,
  readCatalogPatch,
  readContactCreate,
  readContactPatch,
} from "./customer-input.js";
import {
  parseCustomerDirectory,
  parseTenantAccount,
  parseTenantCatalogItem,
  parseTenantContact,
} from "./customer-records.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const known = {
  invalid_account: "Choose a valid account in this company.",
  invalid_contact: "Enter valid contact details.",
  invalid_item: "Enter valid product or service details.",
};

@Injectable()
export class TenantCustomersService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known });
  }

  async list(token: string) {
    const { session } = await this.auth.workspaceAccess(token, "customers");
    const { data, error } = await adminClient().rpc("tenant_customers_list", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Customer records are unavailable.");
    const directory = parseCustomerDirectory(data);
    if (!directory) throw new ServiceUnavailableException("Customer records are unavailable.");
    return directory;
  }

  async createAccount(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "customers", "write");
    const input = readAccountCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_customer_account_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_account: input,
    });
    if (error) this.fail(error, "The account could not be saved.");
    const account = parseTenantAccount(data);
    if (!account) throw new ServiceUnavailableException("The account could not be saved.");
    return account;
  }

  async updateAccount(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "customers", "write");
    if (!isAccountCode(code)) throw new BadRequestException("Enter a valid account.");
    const patch = readAccountPatch(body);
    if (typeof patch === "string") throw new BadRequestException(patch);
    const { data, error } = await adminClient().rpc("tenant_customer_account_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_patch: patch,
    });
    if (error) this.fail(error, "The account could not be saved.");
    if (data == null) throw new NotFoundException("Account was not found.");
    const account = parseTenantAccount(data);
    if (!account) throw new ServiceUnavailableException("The account could not be saved.");
    return account;
  }

  async createContact(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "customers", "write");
    const input = readContactCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_customer_contact_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_contact: input,
    });
    if (error) this.fail(error, "The contact could not be saved.");
    const contact = parseTenantContact(data);
    if (!contact) throw new ServiceUnavailableException("The contact could not be saved.");
    return contact;
  }

  async updateContact(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "customers", "write");
    if (!isContactCode(code)) throw new BadRequestException("Enter a valid contact.");
    const patch = readContactPatch(body);
    if (typeof patch === "string") throw new BadRequestException(patch);
    const { data, error } = await adminClient().rpc("tenant_customer_contact_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_patch: patch,
    });
    if (error) this.fail(error, "The contact could not be saved.");
    if (data == null) throw new NotFoundException("Contact was not found.");
    const contact = parseTenantContact(data);
    if (!contact) throw new ServiceUnavailableException("The contact could not be saved.");
    return contact;
  }

  async createCatalogItem(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "customers", "write");
    const input = readCatalogCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_catalog_item_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_item: input,
    });
    if (error) this.fail(error, "The catalog item could not be saved.");
    const item = parseTenantCatalogItem(data);
    if (!item) throw new ServiceUnavailableException("The catalog item could not be saved.");
    return item;
  }

  async updateCatalogItem(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, "customers", "write");
    if (!isCatalogCode(code)) throw new BadRequestException("Enter a valid catalog item.");
    const patch = readCatalogPatch(body);
    if (typeof patch === "string") throw new BadRequestException(patch);
    const { data, error } = await adminClient().rpc("tenant_catalog_item_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_patch: patch,
    });
    if (error) this.fail(error, "The catalog item could not be saved.");
    if (data == null) throw new NotFoundException("Catalog item was not found.");
    const item = parseTenantCatalogItem(data);
    if (!item) throw new ServiceUnavailableException("The catalog item could not be saved.");
    return item;
  }
}
