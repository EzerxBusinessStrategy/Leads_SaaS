import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const ACCESS_COOKIE = "crms_workspace_access";
const REFRESH_COOKIE = "crms_workspace_refresh";
const apiBase = process.env.CRMS_API_INTERNAL_URL ?? "http://127.0.0.1:4000";
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };

export async function GET() {
  const store = await cookies();
  let access = store.get(ACCESS_COOKIE)?.value;
  const refresh = store.get(REFRESH_COOKIE)?.value;
  const call = (token?: string) =>
    fetch(`${apiBase}/api/v1/tenant/entitlements`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

  try {
    let response = await call(access);
    let refreshed: Tokens | undefined;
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
        response = await call(access);
      }
    }
    const data = (await response.json()) as Record<string, unknown>;
    const next = NextResponse.json(data, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
    if (refreshed) {
      next.cookies.set(ACCESS_COOKIE, refreshed.accessToken, {
        ...cookieOptions,
        maxAge: refreshed.expiresIn,
      });
      next.cookies.set(REFRESH_COOKIE, refreshed.refreshToken, {
        ...cookieOptions,
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    if (response.status === 401) {
      next.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
      next.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    }
    return next;
  } catch {
    return NextResponse.json(
      { message: "Workspace entitlements are unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
