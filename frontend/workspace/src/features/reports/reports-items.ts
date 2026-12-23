import { amountMinor } from "./reports-money";

export type ReportLineItem = {
  name: string;
  quantity: string;
  amount: string;
};

type DetailSection = { section: string; fields: Array<{ label: string; value: string }> };

const itemLabel = /^Item (\d+): (.+)$/;

export function readLineItems(details: DetailSection[] | undefined): ReportLineItem[] {
  const fields = details?.find((section) => section.section === "Items")?.fields ?? [];
  const rows = new Map<number, { name: string; quantity: string; amount: string }>();
  for (const field of fields) {
    const match = itemLabel.exec(field.label);
    if (!match) continue;
    const index = Number(match[1]);
    const current = rows.get(index) ?? { name: "", quantity: "", amount: "" };
    if (match[2] === "Item name") current.name = field.value.trim();
    if (match[2] === "Quantity") current.quantity = field.value.trim();
    if (match[2] === "Amount") current.amount = field.value.trim();
    rows.set(index, current);
  }
  return [...rows.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([, item]) => item)
    .filter((item) => item.name);
}

export function productTotals(detailsList: Array<DetailSection[] | undefined>) {
  const totals = new Map<string, { name: string; quantity: number; amount: bigint; documents: number }>();
  for (const details of detailsList) {
    const seen = new Set<string>();
    for (const item of readLineItems(details)) {
      const current = totals.get(item.name) ?? { name: item.name, quantity: 0, amount: 0n, documents: 0 };
      const quantity = Number(item.quantity);
      current.quantity += Number.isFinite(quantity) ? quantity : 0;
      current.amount += amountMinor(item.amount);
      if (!seen.has(item.name)) {
        current.documents += 1;
        seen.add(item.name);
      }
      totals.set(item.name, current);
    }
  }
  return [...totals.values()].sort((left, right) => (right.amount === left.amount ? left.name.localeCompare(right.name) : right.amount > left.amount ? 1 : -1));
}
