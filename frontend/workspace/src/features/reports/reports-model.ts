import { leadToRecord, type ApiLead } from "../leads/lead-records";
import { paymentToRecord, type ApiPayment } from "../payments-collections/payment-records";
import { proformaToRecord } from "../proforma-invoices/proforma-records";
import type { ApiProforma } from "../proforma-invoices/proforma-api";
import { quotationToRecord } from "../quotations/quotation-records";
import type { ApiQuotation } from "../quotations/quotation-api";
import { taxInvoiceToRecord } from "../tax-invoices/tax-invoice-records";
import type { ApiTaxInvoice } from "../e-invoices/e-invoice-api";
import type { ReportRecord } from "./reports-money";

export function leadReportRecord(lead: ApiLead, now = Date.now()): ReportRecord {
  return { ...leadToRecord(lead, now), amountText: lead.amount };
}

export function paymentReportRecord(payment: ApiPayment, now = Date.now()): ReportRecord {
  return {
    ...paymentToRecord(payment, now),
    amountText: payment.amount,
    ...(payment.taxInvoiceCode ? { taxInvoiceId: payment.taxInvoiceCode } : {}),
  };
}

export function quotationReportRecord(quotation: ApiQuotation, now = Date.now()): ReportRecord {
  return { ...quotationToRecord(quotation, now), amountText: quotation.total ?? "0.00" };
}

export function proformaReportRecord(proforma: ApiProforma, now = Date.now()): ReportRecord {
  return { ...proformaToRecord(proforma, now), amountText: proforma.total ?? "0.00" };
}

export function invoiceReportRecord(invoice: ApiTaxInvoice, now = Date.now()): ReportRecord {
  return { ...taxInvoiceToRecord(invoice, now), amountText: invoice.total };
}
