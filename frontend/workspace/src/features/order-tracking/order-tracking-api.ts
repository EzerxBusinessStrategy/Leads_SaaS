import { tenantApi } from "../workspace/tenant-api";

export type OrderStatus = "Pending" | "In Progress" | "Completed";
export type StageStatus = "Pending" | "In Progress" | "Completed" | "Skipped";

export type WorkflowTemplateId =
  | "general-business"
  | "medical-devices"
  | "manufacturing"
  | "wholesale-distribution"
  | "professional-services"
  | "software-it"
  | "retail-ecommerce"
  | "custom";

export type OrderStage = {
  key: string;
  name: string;
  sequence: number;
  required: boolean;
  status: StageStatus;
  expectedHours: number | null;
  startedAt: string | null;
  dueAt: string | null;
  completedAt: string | null;
  assignedTo: string;
  notes: string;
  details: Record<string, string>;
  actualHours: number | null;
  delayHours: number | null;
};

export type OrderActivity = {
  id: string;
  stageKey: string | null;
  stageName: string | null;
  action: string;
  previousValue: string;
  newValue: string;
  actor: string;
  at: string;
};

export type PaymentState = {
  status: "Paid" | "Partially paid" | "Unpaid";
  paid: string;
  outstanding: string;
  overdue: boolean;
};

export type OrderLinks = {
  payment: PaymentState;
  dispatch: Array<{
    line: number;
    name: string;
    unit: string;
    quantityText: string;
    dispatched: string;
    remaining: string | null;
  }>;
  challans: Array<{ code: string; status: string; date: string; dispatchedThrough: string; trackingNumber: string; goods: string }>;
  eWaybills: Array<{ code: string; status: string; ewbNumber: string; validUntil: string | null; transporterName: string; vehicleNumber: string }>;
  eInvoices: Array<{ code: string; status: string; ackNumber: string }>;
};

export type ApiOrder = {
  code: string;
  status: OrderStatus;
  orderDate: string;
  invoiceDate: string;
  customerName: string;
  assignedTo: string;
  contactPerson: string;
  contactMobile: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  productDetails: string;
  quantity: string;
  invoiceValue: string;
  currency: string;
  courierName: string;
  trackingNumber: string;
  remarks: string;
  workflowTemplate: string;
  workflowVersion: number;
  startedAt: string | null;
  completedAt: string | null;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  progress: number;
  delayed: boolean;
  currentStage: { key: string; name: string; status: StageStatus } | null;
  quotationCode: string;
  dispatched: boolean;
  received: boolean;
  invoiceSendStatus: string;
  taxInvoice: { code: string; date: string; total: string; currency: string; status: string } | null;
  lead: { code: string; name: string; organization: string; email: string; phone: string };
  stages: OrderStage[];
};

export type ApiOrderDetail = ApiOrder & { activities: OrderActivity[]; links: OrderLinks };

export type OrderPage = {
  total: number;
  limit: number;
  offset: number;
  items: ApiOrder[];
  summary: { pending: number; inProgress: number; completed: number; delayed: number };
  filterOptions: { workflowVersions: number[]; assignees: string[]; stages: Array<{ key: string; name: string }> };
};

export type EligibleOrderQuotation = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  quotationDate: string;
  total: string;
  currency: string;
  subject: string;
};

export type EligibleOrderPage = { total: number; limit: number; offset: number; items: EligibleOrderQuotation[] };

export type WorkflowStage = {
  id: string;
  name: string;
  sequence: number;
  defaultExpectedHours: number | null;
  enabled: boolean;
  required: boolean;
};

export type OrderWorkflow = {
  template: WorkflowTemplateId;
  version: number;
  stages: WorkflowStage[];
  saved: boolean;
  updatedAt: string | null;
  updatedBy: string;
};

export type OrderPrefill = {
  quotation: { code: string; date: string; status: string; customerName: string; total: string; currency: string; subject: string };
  lead: { code: string; name: string; organization: string; email: string; phone: string; address: string };
  details: {
    orderDate: string;
    contactPerson: string;
    contactMobile: string;
    email: string;
    billingAddress: string;
    shippingAddress: string;
    productDetails: string;
    quantity: string;
    courierName: string;
    trackingNumber: string;
    courierSource: string;
    trackingSource: string;
  };
  today: string;
  workflow: OrderWorkflow;
  existingOrder: string | null;
};

export type OrderCreateValues = {
  quotationCode: string;
  orderDate: string;
  assignedTo: string;
  courierName: string;
  trackingNumber: string;
  remarks: string;
  stages: Array<{ id: string; included: boolean; expectedHours: number | null }>;
};

export type StageUpdateValues = {
  status: StageStatus;
  startedAt?: string;
  completedAt?: string;
  expectedHours?: number | null;
  assignedTo?: string;
  notes?: string;
  details?: Record<string, string>;
  confirmReopen?: boolean;
};

export type OrderUpdateValues = {
  assignedTo?: string;
  courierName?: string;
  trackingNumber?: string;
  remarks?: string;
};

export type WorkflowSaveValues = {
  template: WorkflowTemplateId;
  stages: Array<Omit<WorkflowStage, "sequence">>;
};

const withQuery = (path: string, query: string) => (query ? `${path}?${query}` : path);
const signalOption = (signal?: AbortSignal) => (signal ? { signal } : {});

export function fetchOrders(query: string, signal?: AbortSignal) {
  return tenantApi<OrderPage>(withQuery("/api/tenant/order-tracking", query), signalOption(signal));
}

export function fetchEligibleOrderQuotations(query: string, signal?: AbortSignal) {
  return tenantApi<EligibleOrderPage>(withQuery("/api/tenant/order-tracking/eligible-quotations", query), signalOption(signal));
}

export function fetchOrderPrefill(quotationCode: string, signal?: AbortSignal) {
  return tenantApi<OrderPrefill>(`/api/tenant/order-tracking/prefill/${encodeURIComponent(quotationCode)}`, signalOption(signal));
}

export type InvoiceSettings = { autoGenerate: boolean; updatedAt: string | null; updatedBy: string };

export type EligibleInvoiceOrder = {
  code: string;
  quotationCode: string;
  leadCode: string;
  customerName: string;
  orderDate: string;
  total: string;
  currency: string;
  email: string;
  dispatched: boolean;
  received: boolean;
};

export function fetchInvoiceSettings(signal?: AbortSignal) {
  return tenantApi<InvoiceSettings>("/api/tenant/order-tracking/invoice-settings", signalOption(signal));
}

export function saveInvoiceSettings(autoGenerate: boolean) {
  return tenantApi<InvoiceSettings>("/api/tenant/order-tracking/invoice-settings", { method: "POST", body: { autoGenerate } });
}

export function fetchEligibleInvoiceOrders(query: string, signal?: AbortSignal) {
  return tenantApi<{ total: number; items: EligibleInvoiceOrder[] }>(
    withQuery("/api/tenant/order-tracking/invoice-eligible", query),
    signalOption(signal),
  );
}

export function generateOrderInvoice(code: string) {
  return tenantApi<ApiOrderDetail>(`/api/tenant/order-tracking/${encodeURIComponent(code)}/invoice`, { method: "POST" });
}

export function markOrderInvoiceSent(code: string) {
  return tenantApi<ApiOrderDetail>(`/api/tenant/order-tracking/${encodeURIComponent(code)}/invoice-sent`, { method: "POST" });
}

export function fetchOrder(code: string, signal?: AbortSignal) {
  return tenantApi<ApiOrderDetail>(`/api/tenant/order-tracking/${encodeURIComponent(code)}`, signalOption(signal));
}

export function createOrder(values: OrderCreateValues) {
  return tenantApi<ApiOrderDetail>("/api/tenant/order-tracking", { method: "POST", body: values });
}

export function updateOrder(code: string, values: OrderUpdateValues) {
  return tenantApi<ApiOrderDetail>(`/api/tenant/order-tracking/${encodeURIComponent(code)}`, { method: "PATCH", body: values });
}

export function updateOrderStage(code: string, stageKey: string, values: StageUpdateValues) {
  return tenantApi<ApiOrderDetail>(
    `/api/tenant/order-tracking/${encodeURIComponent(code)}/stages/${encodeURIComponent(stageKey)}`,
    { method: "PATCH", body: values },
  );
}

export function fetchOrderWorkflow(signal?: AbortSignal) {
  return tenantApi<OrderWorkflow>("/api/tenant/order-tracking/workflow", signalOption(signal));
}

export function saveOrderWorkflow(values: WorkflowSaveValues) {
  return tenantApi<OrderWorkflow>("/api/tenant/order-tracking/workflow", { method: "POST", body: values });
}
