import type { DemoRecord } from "../workspace/mock-data";
import { relativeUpdatedLabel } from "../leads/lead-records";
import { createCreditNote, fetchCreditNotes, type ApiCreditNote } from "./credit-note-api";

export function creditNoteToRecord(note: ApiCreditNote, now = Date.now()): DemoRecord {
  const amount = Number(note.amount);
  return {
    id: note.code,
    name: note.customerName,
    detail: `${note.taxInvoiceCode} · ${note.reason}`,
    status: note.status,
    owner: note.ownerName,
    ownerId: note.ownerRef,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(note.updatedAt, now),
    kind: "Credit note",
    createdAt: note.createdAt,
    issuedAt: note.createdAt,
    leadId: note.leadCode,
    invoiceDetails: [
      {
        section: "Credit note details",
        fields: [
          { label: "Linked tax invoice", value: note.taxInvoiceCode },
          { label: "Credit note date", value: note.creditNoteDate },
          { label: "Customer", value: note.customerName },
          { label: "Currency", value: note.currency },
          { label: "Original invoice total", value: note.invoiceTotal },
          { label: "Deduction amount", value: note.amount },
          { label: "Reason", value: note.reason },
        ],
      },
    ],
  };
}

export async function fetchCreditNoteRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const page = await fetchCreditNotes("limit=200", signal);
  const now = Date.now();
  return page.items.map((note) => creditNoteToRecord(note, now));
}

export async function issueCreditNote(values: Parameters<typeof createCreditNote>[0]): Promise<DemoRecord> {
  return creditNoteToRecord(await createCreditNote(values));
}
