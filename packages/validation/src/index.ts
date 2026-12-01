import { z } from "zod";

export const tenantIdSchema = z.string().uuid();
export type TenantIdInput = z.infer<typeof tenantIdSchema>;
