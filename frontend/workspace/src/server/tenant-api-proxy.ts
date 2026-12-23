import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

const ACCESS_COOKIE = "crms_workspace_access";
const REFRESH_COOKIE = "crms_workspace_refresh";
const apiBase = process.env.CRMS_API_INTERNAL_URL ?? "http://127.0.0.1:4000";
const maxBodyLength = 16 * 1024;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };
type ForwardMethod = "GET" | "POST" | "PATCH" | "DELETE";

const noStore = { "Cache-Control": "no-store" };

function forward(path: string, method: ForwardMethod, token: string | undefined, body: string | undefined) {
  return fetch(`${apiBase}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
}

async function readJsonBody(request: NextRequest, maxLength: number): Promise<string | NextResponse> {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403, headers: noStore });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400, headers: noStore });
  }
  try {
    const raw = await request.text();
    if (raw.length > maxLength) throw new Error("Request too large");
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return raw;
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400, headers: noStore });
  }
}

/**
 * Forwards a signed-in workspace request to the versioned tenant API. The browser only holds
 * HTTP-only session cookies; the API resolves the tenant from the verified session, so no tenant
 * identifier is accepted from or exposed to the client.
 */
export async function proxyTenantApi(
  request: NextRequest,
  apiPath: string,
  options: { maxBodyLength?: number } = {},
): Promise<NextResponse> {
  const method = request.method as ForwardMethod;
  let body: string | undefined;
  if (method !== "GET" && method !== "DELETE") {
    const parsed = await readJsonBody(request, options.maxBodyLength ?? maxBodyLength);
    if (parsed instanceof NextResponse) return parsed;
    body = parsed;
  }
  if (method === "DELETE" && request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403, headers: noStore });
  }
  const path = method === "GET" ? `${apiPath}${request.nextUrl.search}` : apiPath;

  const store = await cookies();
  let access = store.get(ACCESS_COOKIE)?.value;
  const refresh = store.get(REFRESH_COOKIE)?.value;
  let refreshed: Tokens | undefined;
  try {
    let response = await forward(path, method, access, body);
    if (response.status === 401 && refresh) {
      const result = await fetch(`${apiBase}/api/v1/tenant/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: refresh }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (result.ok) {
        refreshed = (await result.json()) as Tokens;
        access = refreshed.accessToken;
        response = await forward(path, method, access, body);
      }
    }
    let data: unknown = { message: "The workspace service returned an unexpected response." };
    try {
      data = await response.json();
    } catch {
      // Keep the generic message when the API did not return JSON.
    }
    const next = NextResponse.json(data, { status: response.status, headers: noStore });
    if (refreshed) {
      next.cookies.set(ACCESS_COOKIE, refreshed.accessToken, { ...cookieOptions, maxAge: refreshed.expiresIn });
      next.cookies.set(REFRESH_COOKIE, refreshed.refreshToken, { ...cookieOptions, maxAge: 60 * 60 * 24 * 7 });
    }
    if (response.status === 401) {
      next.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
      next.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    }
    return next;
  } catch {
    return NextResponse.json(
      { message: "Workspace data is unavailable." },
      { status: 503, headers: noStore },
    );
  }
}
