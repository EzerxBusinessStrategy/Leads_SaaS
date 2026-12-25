import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { parsePlatformTicketDetail, parsePlatformTicketList } from "../platform-dashboard/platform-tickets.js";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { isSupportTicketCode, readSupportCreate, readSupportReply } from "./support-input.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const known = {
  invalid_ticket: "Enter valid ticket details.",
  invalid_transition: "A closed ticket cannot receive a reply.",
};

@Injectable()
export class TenantSupportService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known });
  }

  async list(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_support_list", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Support tickets are unavailable.");
    const tickets = parsePlatformTicketList(typeof data === "string" ? JSON.parse(data) : data);
    if (!tickets) throw new ServiceUnavailableException("Support tickets are unavailable.");
    return { tickets: tickets.filter((ticket) => ticket.tenantId === session.tenantId) };
  }

  async get(token: string, code: string) {
    const { session } = await this.auth.workspaceAccess(token);
    if (!isSupportTicketCode(code)) throw new BadRequestException("Enter a valid ticket.");
    const { data, error } = await adminClient().rpc("tenant_support_get", {
      p_tenant_id: session.tenantId,
      p_code: code,
    });
    if (error) this.fail(error, "Support tickets are unavailable.");
    if (data == null) throw new NotFoundException("Ticket was not found.");
    const ticket = parsePlatformTicketDetail(typeof data === "string" ? JSON.parse(data) : data);
    if (!ticket || ticket.tenantId !== session.tenantId) throw new NotFoundException("Ticket was not found.");
    return { ticket };
  }

  async create(token: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, undefined, "write");
    const input = readSupportCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_support_create", {
      p_tenant_id: session.tenantId,
      p_requester_name: session.adminName,
      p_requester_email: session.adminEmail,
      p_ticket: input,
    });
    if (error) this.fail(error, "The ticket could not be opened.");
    const ticket = parsePlatformTicketDetail(typeof data === "string" ? JSON.parse(data) : data);
    if (!ticket) throw new ServiceUnavailableException("The ticket could not be opened.");
    return { ticket };
  }

  async reply(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, undefined, "write");
    if (!isSupportTicketCode(code)) throw new BadRequestException("Enter a valid ticket.");
    const input = readSupportReply(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_support_reply", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_actor: session.adminName,
      p_note: input.note,
    });
    if (error) this.fail(error, "The reply could not be saved.");
    if (data == null) throw new NotFoundException("Ticket was not found.");
    const ticket = parsePlatformTicketDetail(typeof data === "string" ? JSON.parse(data) : data);
    if (!ticket) throw new ServiceUnavailableException("The reply could not be saved.");
    return { ticket };
  }
}
