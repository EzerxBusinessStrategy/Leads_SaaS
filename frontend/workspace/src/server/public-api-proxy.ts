import { NextResponse, type NextRequest } from "next/server";

const apiBase = process.env.CRMS_API_INTERNAL_URL ?? "http://127.0.0.1:4000";
const maxBodyLength = 16 * 1024;
const noStore = { "Cache-Control": "no-store" };

async function readJsonBody(request: NextRequest): Promise<string | NextResponse> {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403, headers: noStore });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400, headers: noStore });
  }
  try {
    const raw = await request.text();
    if (raw.length > maxBodyLength) throw new Error("Request too large");
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return raw;
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400, headers: noStore });
  }
}

/** Forwards an unauthenticated public complaint request. Tenant identity is resolved from the company slug on the API. */
export async function proxyPublicApi(request: NextRequest, apiPath: string): Promise<NextResponse> {
  const method = request.method === "POST" ? "POST" : "GET";
  let body: string | undefined;
  if (method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed instanceof NextResponse) return parsed;
    body = parsed;
  }
  try {
    const response = await fetch(`${apiBase}${apiPath}`, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    let data: unknown = { message: "The complaint service returned an unexpected response." };
    try {
      data = await response.json();
    } catch {
      // Keep the generic message when the API did not return JSON.
    }
    return NextResponse.json(data, { status: response.status, headers: noStore });
  } catch {
    return NextResponse.json({ message: "Complaint service is unavailable." }, { status: 503, headers: noStore });
  }
}
