const eligiblePageSize = 50;

/** Loads every eligible invoice page so a generate form can offer a complete dropdown. */
export async function fetchAllEligiblePages<T>(
  fetchPage: (query: string, signal?: AbortSignal) => Promise<{ items: T[]; total: number }>,
  signal: AbortSignal,
): Promise<{ items: T[]; total: number }> {
  const items: T[] = [];
  let total: number | undefined;
  let offset = 0;
  do {
    const params = new URLSearchParams({ limit: String(eligiblePageSize), offset: String(offset) });
    const page = await fetchPage(params.toString(), signal);
    total = page.total;
    items.push(...page.items);
    offset += page.items.length;
    if (!page.items.length) break;
  } while (offset < total && !signal.aborted);
  return { items, total: total ?? 0 };
}
