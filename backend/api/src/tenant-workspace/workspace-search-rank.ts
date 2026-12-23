export type SearchKind =
  | "page"
  | "setting"
  | "lead"
  | "quotation"
  | "proforma"
  | "outreach"
  | "tax-invoice"
  | "payment"
  | "e-invoice"
  | "e-waybill"
  | "challan"
  | "order";

export type SearchHit = {
  kind: SearchKind;
  title: string;
  subtitle: string;
  code: string;
  href: string;
  score: number;
};

const kindByPrefix: Record<string, SearchKind> = {
  ld: "lead",
  qt: "quotation",
  pi: "proforma",
  inv: "tax-invoice",
  out: "outreach",
  pay: "payment",
  ei: "e-invoice",
  ew: "e-waybill",
  dc: "challan",
  ot: "order",
};

export function normalizeSearchText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function searchTokens(query: string) {
  return normalizeSearchText(query).split(" ").filter(Boolean).slice(0, 6);
}

export function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

/** Identifies whether the query looks like a document code, email, phone, or free text. */
export function classifySearchQuery(query: string): {
  type: "code" | "email" | "phone" | "text";
  kind: SearchKind | null;
} {
  const normalized = normalizeSearchText(query);
  if (normalized.includes("@")) return { type: "email", kind: null };
  if (digitsOnly(query).length >= 6 && /^[+0-9\s()-]+$/.test(query.trim())) {
    return { type: "phone", kind: null };
  }
  const prefix = normalized.match(/^([a-z]{2,3})-?\d/);
  const kind = prefix ? (kindByPrefix[prefix[1] ?? ""] ?? null) : null;
  if (kind) return { type: "code", kind };
  return { type: "text", kind: null };
}

function haystack(hit: Pick<SearchHit, "code" | "title" | "subtitle">) {
  return normalizeSearchText(`${hit.code} ${hit.title} ${hit.subtitle}`);
}

/** Higher scores are better matches. Zero means the query does not match this hit. */
export function scoreSearchHit(
  query: string,
  hit: Pick<SearchHit, "kind" | "code" | "title" | "subtitle">,
): number {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return 0;
  const text = haystack(hit);
  if (!tokens.every((token) => text.includes(token))) return 0;

  const normalized = normalizeSearchText(query);
  const code = normalizeSearchText(hit.code);
  const title = normalizeSearchText(hit.title);
  const classified = classifySearchQuery(query);
  let score = 20;

  if (code && code === normalized) score += 80;
  else if (code && code.startsWith(normalized)) score += 70;
  else if (code && code.includes(normalized)) score += 40;

  if (title === normalized) score += 50;
  else if (title.startsWith(normalized)) score += 35;
  else if (title.includes(normalized)) score += 20;

  if (classified.type === "code" && classified.kind === hit.kind) score += 15;
  if (classified.type === "email" && text.includes(normalized)) score += 20;
  if (classified.type === "phone") {
    const queryDigits = digitsOnly(query);
    if (queryDigits && digitsOnly(`${hit.code} ${hit.title} ${hit.subtitle}`).includes(queryDigits)) {
      score += 20;
    }
  }
  if (hit.kind === "page" || hit.kind === "setting") score += 5;
  return score;
}

export function rankSearchHits(query: string, hits: Array<Omit<SearchHit, "score">>, limit: number) {
  return hits
    .map((hit) => ({ ...hit, score: scoreSearchHit(query, hit) }))
    .filter((hit) => hit.score > 0)
    .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title))
    .slice(0, limit);
}
