import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  parsePublicCompany,
  parsePublicComplaint,
  parsePublicComplaintCreated,
  parseTenantComplaintDetail,
  parseTenantComplaintList,
} from "./complaint-records.js";
import {
  isComplaintCode,
  readComplaintReply,
  readComplaintSlug,
  readComplaintUpdate,
  readPublicComplaintCreate,
  readPublicComplaintLookup,
  readPublicComplaintReply,
} from "./complaint-input.js";
import { adminClient, failRpc, type RpcError } from "./tenant-rpc.js";

const known = {
  invalid_complaint: "Enter valid complaint details.",
  invalid_transition: "A closed complaint cannot receive a reply.",
  complaint_rate_limited: "Too many complaints were sent from this lead ID. Try again later.",
  lead_id_required: "Enter your lead ID. Tracking needs this ID.",
  lead_not_found: "Enter a valid lead ID for this company.",
  lead_email_mismatch: "Enter the email recorded for this lead ID.",
};

@Injectable()
export class TenantComplaintsService {
  constructor(private readonly auth: TenantAuthService) {}

  private fail(error: RpcError, unavailable: string): never {
    return failRpc(error, unavailable, { known });
  }

  async publicCompany(slug: string) {
    const clean = readComplaintSlug(slug);
    if (!clean) throw new NotFoundException("This complaint page is not available.");
    const { data, error } = await adminClient().rpc("public_complaint_company", { p_slug: clean });
    if (error) this.fail(error, "The complaint page is unavailable.");
    const company = parsePublicCompany(typeof data === "string" ? JSON.parse(data) : data);
    if (!company) throw new NotFoundException("This complaint page is not available.");
    return { company };
  }

  async publicCreate(slug: string, body: Record<string, unknown>) {
    const clean = readComplaintSlug(slug);
    if (!clean) throw new NotFoundException("This complaint page is not available.");
    const input = readPublicComplaintCreate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("public_complaint_create", {
      p_slug: clean,
      p_input: input,
    });
    if (error) this.fail(error, "The complaint could not be submitted.");
    const complaint = parsePublicComplaintCreated(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaint) throw new ServiceUnavailableException("The complaint could not be submitted.");
    return { complaint };
  }

  async publicStatus(slug: string, body: Record<string, unknown>) {
    const clean = readComplaintSlug(slug);
    if (!clean) throw new NotFoundException("This complaint page is not available.");
    const input = readPublicComplaintLookup(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("public_complaint_status", {
      p_slug: clean,
      p_code: input.code,
      p_email: input.email,
      p_lead_code: input.leadCode,
    });
    if (error) this.fail(error, "The complaint could not be loaded.");
    if (data == null) throw new NotFoundException("Complaint was not found.");
    const complaint = parsePublicComplaint(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaint) throw new NotFoundException("Complaint was not found.");
    return { complaint };
  }

  async publicReply(slug: string, body: Record<string, unknown>) {
    const clean = readComplaintSlug(slug);
    if (!clean) throw new NotFoundException("This complaint page is not available.");
    const input = readPublicComplaintReply(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("public_complaint_reply", {
      p_slug: clean,
      p_code: input.code,
      p_email: input.email,
      p_lead_code: input.leadCode,
      p_note: input.note,
    });
    if (error) this.fail(error, "The reply could not be saved.");
    if (data == null) throw new NotFoundException("Complaint was not found.");
    const complaint = parsePublicComplaint(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaint) throw new ServiceUnavailableException("The reply could not be saved.");
    return { complaint };
  }

  async list(token: string) {
    const { session } = await this.auth.workspaceAccess(token);
    const { data, error } = await adminClient().rpc("tenant_complaints_list", {
      p_tenant_id: session.tenantId,
    });
    if (error) this.fail(error, "Complaints are unavailable.");
    const complaints = parseTenantComplaintList(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaints) throw new ServiceUnavailableException("Complaints are unavailable.");
    return { complaints, intakePath: `/raise-complaint/${session.slug}` };
  }

  async get(token: string, code: string) {
    const { session } = await this.auth.workspaceAccess(token);
    if (!isComplaintCode(code)) throw new BadRequestException("Enter a valid complaint.");
    const { data, error } = await adminClient().rpc("tenant_complaint_get", {
      p_tenant_id: session.tenantId,
      p_code: code,
    });
    if (error) this.fail(error, "Complaints are unavailable.");
    if (data == null) throw new NotFoundException("Complaint was not found.");
    const complaint = parseTenantComplaintDetail(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaint) throw new NotFoundException("Complaint was not found.");
    return { complaint };
  }

  async reply(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, undefined, "write");
    if (!isComplaintCode(code)) throw new BadRequestException("Enter a valid complaint.");
    const input = readComplaintReply(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_complaint_reply", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_actor: session.adminName,
      p_note: input.note,
    });
    if (error) this.fail(error, "The reply could not be saved.");
    if (data == null) throw new NotFoundException("Complaint was not found.");
    const complaint = parseTenantComplaintDetail(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaint) throw new ServiceUnavailableException("The reply could not be saved.");
    return { complaint };
  }

  async update(token: string, code: string, body: Record<string, unknown>) {
    const { session } = await this.auth.workspaceAccess(token, undefined, "write");
    if (!isComplaintCode(code)) throw new BadRequestException("Enter a valid complaint.");
    const input = readComplaintUpdate(body);
    if (typeof input === "string") throw new BadRequestException(input);
    const { data, error } = await adminClient().rpc("tenant_complaint_update", {
      p_tenant_id: session.tenantId,
      p_code: code,
      p_actor: session.adminName,
      p_patch: input,
    });
    if (error) this.fail(error, "The complaint could not be updated.");
    if (data == null) throw new NotFoundException("Complaint was not found.");
    const complaint = parseTenantComplaintDetail(typeof data === "string" ? JSON.parse(data) : data);
    if (!complaint) throw new ServiceUnavailableException("The complaint could not be updated.");
    return { complaint };
  }
}
