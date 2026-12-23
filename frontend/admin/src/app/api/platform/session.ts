import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const ACCESS_COOKIE = "crms_admin_access";
const REFRESH_COOKIE = "crms_admin_refresh";
const apiBase = process.env.CRMS_API_INTERNAL_URL ?? "http://127.0.0.1:4000";
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };

export async function proxyPlatformApi(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: Record<string, unknown>,
  timeoutMs = 15000,
) {
  const store = await cookies();
  let access = store.get(ACCESS_COOKIE)?.value;
  const refresh = store.get(REFRESH_COOKIE)?.value;
  const call = (token?: string) =>
    fetch(`${apiBase}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body && method !== "GET" && method !== "DELETE" ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

  try {
    let response = await call(access);
    let refreshed: Tokens | undefined;
    if (response.status === 401 && refresh) {
      const result = await fetch(`${apiBase}/api/v1/platform/auth/refresh`, {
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
    const next = NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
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
    return NextResponse.json({ message: "Platform data is unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function proxyPlatformDownload(path: string, timeoutMs = 15000) {
  const store = await cookies();
  let access = store.get(ACCESS_COOKIE)?.value;
  const refresh = store.get(REFRESH_COOKIE)?.value;
  const call = (token?: string) =>
    fetch(`${apiBase}${path}`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  try {
    let response = await call(access);
    let refreshed: Tokens | undefined;
    if (response.status === 401 && refresh) {
      const result = await fetch(`${apiBase}/api/v1/platform/auth/refresh`, {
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
    if (!response.ok) {
      const data = (await response.json().catch(() => ({ message: "Invoice download is unavailable." }))) as Record<
        string,
        unknown
      >;
      const next = NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
      if (refreshed) {
        next.cookies.set(ACCESS_COOKIE, refreshed.accessToken, { ...cookieOptions, maxAge: refreshed.expiresIn });
        next.cookies.set(REFRESH_COOKIE, refreshed.refreshToken, { ...cookieOptions, maxAge: 60 * 60 * 24 * 7 });
      }
      if (response.status === 401) {
        next.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
        next.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions, maxAge: 0 });
      }
      return next;
    }
    const bytes = await response.arrayBuffer();
    const next = new NextResponse(bytes, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": response.headers.get("content-type") ?? "text/html; charset=utf-8",
        "Content-Disposition": response.headers.get("content-disposition") ?? "attachment; filename=invoice.html",
      },
    });
    if (refreshed) {
      next.cookies.set(ACCESS_COOKIE, refreshed.accessToken, { ...cookieOptions, maxAge: refreshed.expiresIn });
      next.cookies.set(REFRESH_COOKIE, refreshed.refreshToken, { ...cookieOptions, maxAge: 60 * 60 * 24 * 7 });
    }
    return next;
  } catch {
    return NextResponse.json({ message: "Platform data is unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
