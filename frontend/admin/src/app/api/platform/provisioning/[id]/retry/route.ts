import { NextRequest, NextResponse } from "next/server";
import { proxyPlatformApi } from "../../../session";

const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  const { id } = await context.params;
  if (!jobIdPattern.test(id)) {
    return NextResponse.json({ message: "Enter a valid provisioning job." }, { status: 400 });
  }
  return proxyPlatformApi(`/api/v1/platform/provisioning/${id}/retry`, "POST");
}
