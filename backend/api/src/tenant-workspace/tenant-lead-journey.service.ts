import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { parseLeadJourney } from "./lead-journey-records.js";
import { adminClient, failRpc } from "./tenant-rpc.js";

const leadCodePattern = /^LD-\d{1,12}$/;

/**
 * Everything linked to one lead, gathered in a single database call. The lead module gates access; each linked
 * section is included only when the company also has that module, so a company without finance never sees
 * payments here even though the lead itself is readable.
 */
@Injectable()
export class TenantLeadJourneyService {
  constructor(private readonly auth: TenantAuthService) {}

  async get(token: string, code: string) {
    const { session, moduleIds, workspace } = await this.auth.workspaceAccess(token, "leads");
    if (!leadCodePattern.test(code)) throw new NotFoundException("Lead not found.");
    const { data, error } = await adminClient().rpc("tenant_lead_journey", {
      p_tenant_id: session.tenantId,
      p_lead_code: code,
      p_timezone: workspace.defaults.timezone,
      p_include_documents: moduleIds.includes("sales-documents"),
      p_include_operations: moduleIds.includes("operations"),
      p_include_payments: moduleIds.includes("finance"),
    });
    if (error) failRpc(error, "The lead journey is unavailable.");
    if (data === null) throw new NotFoundException("Lead not found.");
    const journey = parseLeadJourney(data);
    if (!journey) throw new ServiceUnavailableException("The lead journey is unavailable.");
    return { ...journey, defaultCurrency: workspace.defaults.currency };
  }
}