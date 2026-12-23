import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

const ACCESS_COOKIE = "crms_workspace_access";
const REFRESH_COOKIE = "crms_workspace_refresh";
const actions = new Set(["password", "me", "password-change", "logout"]);
const apiBase = process.env.CRMS_API_INTERNAL_URL ?? "http://127.0.0.1:4000";
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };

async function callApi(action: string, method: string, body?: Record<string, unknown>, token?: string) {
  return fetch(`${apiBase}/api/v1/tenant/auth/${action}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body && method !== "GET" ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
}

async function handle(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!actions.has(action) || (request.method === "GET") !== (action === "me")) {
    return NextResponse.json({ message: "Not found." }, { status: 404 });
  }
  if (request.method === "POST" && request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  let body: Record<string, unknown> = {};
  if (request.method === "POST") {
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return NextResponse.json({ message: "Invalid request." }, { status: 400 });
    }
    try {
      const raw = await request.text();
      if (raw.length > 8192) throw new Error("Request too large");
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
      body = value as Record<string, unknown>;
    } catch {
      return NextResponse.json({ message: "Invalid request." }, { status: 400 });
    }
  }
  const store = await cookies();
  let access = store.get(ACCESS_COOKIE)?.value;
  let refresh = store.get(REFRESH_COOKIE)?.value;
  let refreshed: Tokens | undefined;
  const protectedAction = action === "me" || action === "password-change" || action === "logout";
  try {
    let response = await callApi(
      action,
      request.method,
      action === "password-change" ? { ...body, refreshToken: refresh } : body,
      protectedAction ? access : undefined,
    );
    if (protectedAction && response.status === 401 && refresh) {
      const result = await callApi("refresh", "POST", { refreshToken: refresh });
      if (result.ok) {
        refreshed = (await result.json()) as Tokens;
        access = refreshed.accessToken;
        refresh = refreshed.refreshToken;
        response = await callApi(
          action,
          request.method,
          action === "password-change" ? { ...body, refreshToken: refresh } : body,
          access,
        );
      }
    }
    const data = (await response.json()) as Record<string, unknown>;
    const result = NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
    if (response.ok && action === "password") {
      const tokens = data as Tokens & { mustChangePassword?: boolean };
      const signedIn = NextResponse.json(
        { message: "Signed in.", mustChangePassword: tokens.mustChangePassword === true },
        { headers: { "Cache-Control": "no-store" } },
      );
      signedIn.cookies.set(ACCESS_COOKIE, tokens.accessToken, { ...cookieOptions, maxAge: tokens.expiresIn });
      signedIn.cookies.set(REFRESH_COOKIE, tokens.refreshToken, { ...cookieOptions, maxAge: 60 * 60 * 24 * 7 });
      return signedIn;
    }
    if (refreshed && action !== "logout") {
      result.cookies.set(ACCESS_COOKIE, refreshed.accessToken, { ...cookieOptions, maxAge: refreshed.expiresIn });
      result.cookies.set(REFRESH_COOKIE, refreshed.refreshToken, { ...cookieOptions, maxAge: 60 * 60 * 24 * 7 });
    }
    if (action === "logout" || (protectedAction && response.status === 401)) {
      result.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
      result.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    }
    return result;
  } catch {
    return NextResponse.json({ message: "Authentication service is unavailable." }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
