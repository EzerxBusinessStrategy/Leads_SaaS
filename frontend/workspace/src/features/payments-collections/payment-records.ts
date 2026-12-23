import type { DemoRecord } from "../workspace/mock-data";
import { relativeUpdatedLabel } from "../leads/lead-records";
import { tenantApi } from "../workspace/tenant-api";

export type ApiPayment = {
  code: string;
  name: string;
  detail: string;
  status: string;
  ownerRef: string;
  ownerName: string;
  amount: string;
  leadCode: string | null;
  taxInvoiceCode: string | null;
  createdAt: string;
  updatedAt: string;
};

export function paymentToRecord(payment: ApiPayment, now = Date.now()): DemoRecord {
  const amount = Number(payment.amount);
  return {
    id: payment.code,
    name: payment.name,
    detail: payment.detail || "Payment record",
    status: payment.status,
    owner: payment.ownerName,
    ownerId: payment.ownerRef,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(payment.updatedAt, now),
    kind: "Payment",
    createdAt: payment.createdAt,
    ...(payment.leadCode ? { leadId: payment.leadCode } : {}),
  };
}

export async function fetchPaymentRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const { payments } = await tenantApi<{ payments: ApiPayment[] }>(
    "/api/tenant/payments",
    signal ? { signal } : {},
  );
  const now = Date.now();
  return payments.map((payment) => paymentToRecord(payment, now));
}

export async function createPaymentRecord(values: {
  name: string;
  detail: string;
  amount: string;
  leadCode?: string;
  taxInvoiceCode?: string;
}): Promise<DemoRecord> {
  const payment = await tenantApi<ApiPayment>("/api/tenant/payments", { method: "POST", body: values });
  return paymentToRecord(payment);
}

export async function updatePaymentStatus(code: string, status: string): Promise<DemoRecord> {
  const payment = await tenantApi<ApiPayment>(`/api/tenant/payments/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: { status },
  });
  return paymentToRecord(payment);
}
