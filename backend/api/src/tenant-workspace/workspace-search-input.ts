const maxQueryLength = 80;

function hasControlCharacter(value: string) {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 32) return true;
  }
  return false;
}

/** Reads the workspace search text. Empty or oversized values are rejected. */
export function readWorkspaceSearchQuery(query: Record<string, unknown>): string {
  const raw = query.q;
  if (typeof raw !== "string") return "";
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text || text.length > maxQueryLength) return "";
  if (hasControlCharacter(text)) return "";
  return text;
}

export function workspaceSearchQueryError(query: Record<string, unknown>): string | null {
  const raw = query.q;
  if (raw === undefined || raw === "") return "Enter something to search.";
  if (typeof raw !== "string") return "Enter valid search text.";
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return "Enter something to search.";
  if (text.length > maxQueryLength) return "Enter a shorter search.";
  if (hasControlCharacter(text)) return "Enter valid search text.";
  return null;
}
