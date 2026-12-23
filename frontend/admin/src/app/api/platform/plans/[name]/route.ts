import { NextRequest, NextResponse } from "next/server";
import { proxyPlatformApi } from "../../session";

type Params = { params: Promise<{ name: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
  const { name } = await params;
  if (!name?.trim()) {
    return NextResponse.json({ message: "Enter a valid plan name." }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > 4096) throw new Error("Request too large");
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return proxyPlatformApi(
      `/api/v1/platform/plans/${encodeURIComponent(name)}`,
      "PATCH",
      value as Record<string, unknown>,
    );
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  const { name } = await params;
  if (!name?.trim()) {
    return NextResponse.json({ message: "Enter a valid plan name." }, { status: 400 });
  }
  return proxyPlatformApi(`/api/v1/platform/plans/${encodeURIComponent(name)}`, "DELETE");
}
