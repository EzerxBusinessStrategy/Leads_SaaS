import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createClient } from "@supabase/supabase-js";

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
const constraintFailureCodes = new Set(["22023", "22P02", "22007", "23502", "23503", "23514"]);

export type RpcError = { code?: string; message?: string };

export function adminClient() {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new ServiceUnavailableException("Workspace data is not configured.");
  return createClient(url, secret, clientOptions);
}

/**
 * Maps a database failure to an HTTP error without leaking database messages. `known` maps the
 * exception names raised by our own RPCs (never arbitrary database text) to safe messages.
 */
export function failRpc(
  error: RpcError,
  unavailable: string,
  options: { conflict?: string; known?: Record<string, string> } = {},
): never {
  if (error.code === "23505") {
    // A conflict our own RPC named (for example a duplicate number) wins over the generic message.
    const named = Object.keys(options.known ?? {}).find((name) => error.message === name);
    const message = named ? options.known?.[named] : undefined;
    if (message) throw new ConflictException(message);
    if (options.conflict) throw new ConflictException(options.conflict);
  }
  if (error.code && constraintFailureCodes.has(error.code)) {
    const key = Object.keys(options.known ?? {}).find((name) => error.message === name);
    const message = key ? options.known?.[key] : undefined;
    throw new BadRequestException(message ?? "The request could not be saved. Check the values and try again.");
  }
  throw new ServiceUnavailableException(unavailable);
}
