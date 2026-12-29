"use client";

import { useEffect, useRef, useState } from "react";

type TourStep = { target: HTMLElement; title: string; description: string; selector?: string };

export function WorkspaceTour({ storageKey, replay, page }: { storageKey: string; replay: number; page: "dashboard" | "leads" | "journey" | "outreach" | "outreach-form" | "quotation" | "quotation-form" | "proforma" | "proforma-form" | "tax" | "tax-form" | "einvoice" | "einvoice-form" | "ewaybill" | "ewaybill-form" | "challan" | "order" | "order-form" | "general" }) {
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const lastReplay = useRef(replay);

  const start = () => {
    const visible = (element: HTMLElement) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
    };
    const find = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).find(visible);
    const section = (title: string) => Array.from(document.querySelectorAll<HTMLElement>(".page-content section"))
      .find((element) => visible(element) && element.querySelector("h2")?.textContent?.trim().startsWith(title));
    const dialogSection = (title: string) => Array.from(document.querySelectorAll<HTMLElement>(".order-tracking-create-section"))
      .find((element) => visible(element) && element.querySelector("h3")?.textContent?.trim() === title);
    const navigation = find(".workspace-sidebar") ?? find(".mobile-menu-button");
    const heading = find(".page-content h1");
    const filter = find(".page-content input:not([type=hidden]), .page-content select");
    const action = Array.from(document.querySelectorAll<HTMLElement>(".page-content button"))
      .find((button) => visible(button) && !button.closest(".preview-banner") && !button.hasAttribute("disabled") && Boolean(button.textContent?.trim()));
    const metric = (label: string) => Array.from(document.querySelectorAll<HTMLElement>(".dashboard-metrics .metric-card"))
      .find((card) => visible(card) && card.querySelector("p")?.textContent === label);
    const dashboardSteps = [
      { target: heading, title: "Your dashboard", description: "Start here for a summary of your leads, pipeline and follow-ups. The information shown depends on your module access." },
      { target: find('[data-tour="dashboard-new-lead"]'), title: "New lead", description: "Open the lead form to add a new opportunity and its details to your workspace." },
      { target: find('[data-tour="dashboard-reports"]'), title: "View reports", description: "Open the sales report to explore the available reporting and analysis." },
      { target: find(".dashboard-filters"), title: "Dashboard filters", description: "Filter leads by creation date. Advanced filters add owner, stage, source and lead value; the matching lead figures and lists update together." },
      { target: metric("Total leads"), title: "Total leads", description: "The number of leads matching your selected filters, including open and converted leads." },
      { target: metric("Open opportunities"), title: "Open opportunities", description: "Matching leads still in the active pipeline, excluding converted, rejected and disqualified leads." },
      { target: metric("Conversion rate"), title: "Conversion rate", description: "The percentage of matching leads currently marked converted: converted leads divided by total matching leads." },
      { target: metric("Pipeline value"), title: "Pipeline value", description: "The combined estimated value of the matching open opportunities." },
      { target: metric("Scheduled follow-ups"), title: "Scheduled follow-ups", description: "The number of matching leads with a follow-up assigned to you." },
      { target: metric("Payments received"), title: "Payments received", description: "The total of demo payments marked received across the workspace. Lead filters do not change this figure." },
      { target: find(".dashboard-trend-panel"), title: "Pipeline chart", description: "Compare open pipeline by stage. Switch between Value and Leads, and select a point to see the stage details." },
      { target: find(".action-panel"), title: "Upcoming follow-ups", description: "Review your overdue, due today and upcoming follow-ups. Select a lead to open its details; admins can also view team follow-ups." },
      { target: find(".pipeline-panel"), title: "Pipeline overview", description: "See how many matching open leads are in each stage and their total estimated value. Open pipeline takes you to the pipeline view." },
      { target: find(".recent-panel"), title: "Recent opportunities", description: "Review a short list of matching leads. Select a record for details or choose View all leads to open the full list." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const leadsSteps = [
      { target: heading, title: "All leads", description: "Review and manage the leads available in this workspace. Use the controls below to narrow the list and open a record." },
      { target: find('.view-tabs a[href="/leads"]'), title: "All leads", description: "This view lists the available leads. Search and filters narrow the results shown in the table." },
      { target: find('.view-tabs a[href="/leads/mine"]'), title: "My leads", description: "Open this view to see leads assigned to your user." },
      { target: find('.view-tabs a[href="/leads/follow-ups"]'), title: "Follow-ups", description: "See leads with scheduled follow-ups, ordered by their scheduled date." },
      { target: find('.view-tabs a[href="/leads/pipeline"]'), title: "Pipeline", description: "Open the pipeline board to see leads grouped by their current stage." },
      { target: find('[data-tour="leads-search"]'), title: "Search leads", description: "Search by name, contact details, lead ID and other recorded information. The list updates as you type." },
      { target: find('[data-tour="leads-status"]'), title: "Filter by status", description: "Select a lead status to show only records currently in that status." },
      { target: find('[data-tour="leads-origin"]'), title: "Filter by origin", description: "Choose an origin to focus on leads from a particular source." },
      { target: find('[data-tour="leads-date"]'), title: "Filter by created date", description: "Limit the list to leads created today, in the last 7 days or in the last 30 days." },
      { target: find('[data-tour="leads-owner"]'), title: "Filter by assigned user", description: "Select an owner to see leads assigned to that user." },
      { target: find('[data-tour="leads-page-size"]'), title: "Rows per page", description: "Choose how many matching leads appear on each page, or show all." },
      { target: find('[data-tour="leads-clear"]'), title: "Clear filters", description: "Reset the search, status, origin, date and owner filters to see the full list again." },
      { target: find('[data-tour="leads-export"]'), title: "Export leads", description: "Export the matching leads to CSV after confirming the number of records." },
      { target: find('[data-tour="leads-add"]'), title: "Add lead", description: "Open the lead form to enter a new lead, including whether it is inbound or outbound." },
      { target: find('.lead-table-scroll'), title: "Lead records", description: "Review contact, organization, origin, lead type, owner and status information. Scroll horizontally to see all columns." },
      { target: find('.lead-row-actions'), title: "Record actions", description: "Use View or Edit to open a lead, or move it to the recycle bin. Actions are shown for each row." },
      { target: find('.table-footer'), title: "Page through results", description: "See the displayed range and use Previous and Next to move between pages." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const journeySteps = [
      { target: heading, title: "Leads journey", description: "Select a lead to follow everything linked to it, from the first enquiry through to payment, in one place." },
      { target: find('[data-tour="journey-select"]'), title: "Choose a lead", description: "Search by name, company, code or owner and select a lead. Use Archived to look at journeys you have already closed." },
      { target: find('[data-tour="journey-header"]'), title: "Lead summary", description: "The lead's contact details, owner, status and age. Open the lead, refresh the journey, or archive it once a tax invoice has been issued." },
      { target: find('[data-tour="journey-stages"]'), title: "Progress", description: "Each step of the path shows how many records exist and how many are completed. Select a step to show only its records in the timeline." },
      { target: find('[data-tour="journey-money"]'), title: "Money summary", description: "Invoiced, received, outstanding and overdue amounts for this lead, based on issued tax invoices and received payments." },
      { target: find('[data-tour="journey-timeline"]'), title: "Timeline", description: "Every linked record in the order it was created, with its status, amount, owner and the records it came from. Open Details for more." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const outreachSteps = [
      { target: heading, title: "Sales outreach", description: "Review the outreach records saved for your company and prepare personalized introductions for customers." },
      { target: find('[data-tour="outreach-create"]'), title: "New outreach", description: "Open the outreach form. Create the lead first, then choose that lead from the dropdown." },
      { target: find(".sales-outreach-list .intro-filters"), title: "Search and dates", description: "Search by outreach number or customer information, and narrow results by status or date. Clear resets these filters." },
      { target: find(".sales-outreach-list .table-scroll"), title: "Outreach records", description: "Review the recipient, subject, amount and status of saved outreach records. Use View to open its details, or Edit to change an outreach that has not been marked as sent." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const outreachFormSteps = [
      { target: heading, title: "Create sales outreach", description: "Prepare a personalized message and review it before opening an email draft." },
      { target: section("Lead"), title: "Select a lead", description: "Choose an existing lead from the dropdown. Recipient fields fill from that lead, and outreach cannot be saved without it." },
      { target: section("Company letterhead"), title: "Company letterhead", description: "Admins can upload header and footer images for the visual preview. These images are not included in the mail draft." },
      { target: section("Reference"), title: "Reference and subject", description: "Review the outreach number (assigned when you save), and enter the date, salutation and email subject." },
      { target: section("Recipient"), title: "Recipient", description: "Enter the customer name and email, along with any organization, mobile or contact details." },
      { target: section("Email message"), title: "Email message", description: "Write the message that will appear in the email draft." },
      { target: section("Email signature"), title: "Email signature", description: "Edit the signature for this outreach message." },
      { target: section("Commercial details"), title: "Commercial details", description: "Add the price, currency and included items. Admins can save these as workspace defaults." },
      { target: section("Document library"), title: "Document links", description: "Select document links to include in the email. Admins can manage the workspace link library." },
      { target: section("Internal notes"), title: "Internal notes", description: "Keep notes for the workspace; these are not included in the email." },
      { target: find(".sales-outreach-preview"), title: "Live preview", description: "See the message update as you edit. The letterhead is shown here for preview only." },
      { target: find('[data-tour="outreach-save"]'), title: "Save", description: "Save the outreach to your company database so it appears in the outreach list and on the lead journey." },
      { target: find('[data-tour="outreach-preview-action"]'), title: "Preview", description: "Move to the live email preview on this page." },
      { target: find('[data-tour="outreach-send"]'), title: "Send mail", description: "Save the outreach and open a text-and-links draft in your email app. The workspace does not send email itself." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const quotationSteps = [
      { target: heading, title: "Quotations", description: "Review and manage the quotations saved for your company." },
      { target: find('[data-tour="quotation-create"]'), title: "Generate quotation", description: "Open the form to prepare a new quotation draft." },
      { target: find(".introductions-panel .intro-filters"), title: "Find quotations", description: "Filter the list by search text, status, currency and date. Clear resets those filters." },
      { target: find(".introductions-panel .table-scroll"), title: "Quotation records", description: "Review quotation dates, customer, currency, total and status. Select View to open a record." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const quotationFormSteps = [
      { target: heading, title: "Generate quotation", description: "Complete the sections below to save a quotation draft in this demo workspace." },
      { target: section("Related lead"), title: "Related lead", description: "Optionally link this quotation to a lead so the records appear together in its journey." },
      { target: section("Quotation details"), title: "Quotation details", description: "The quotation number is assigned when you save. Enter the date and expiry date." },
      { target: section("Document type and currency"), title: "Document and currency", description: "Set the customer country and the document and currency details available in this form." },
      { target: section("Customer details"), title: "Customer details", description: "Enter the customer, billing and shipping addresses, place of supply and contact details." },
      { target: section("Items"), title: "Items", description: "Add products or services with quantities, rates, tax and discount details. You can add or remove item rows." },
      { target: section("Notes"), title: "Notes", description: "Add any additional notes needed for the quotation." },
      { target: section("Amount summary"), title: "Amount summary", description: "Enter the subtotal, taxes, discount, adjustment and grand total. Check the amounts before saving." },
      { target: section("Company information"), title: "Company information", description: "Enter the company details to include with the quotation." },
      { target: section("Bank details"), title: "Bank details", description: "Enter the payment and bank details for this draft." },
      { target: section("Terms and conditions"), title: "Terms and conditions", description: "Add or remove the terms to include in the quotation." },
      { target: section("Authorized signatory"), title: "Authorized signatory", description: "Enter the signatory details and choose an uploaded signature stamp for the PDF." },
      { target: find(".tax-invoice-actions"), title: "Save quotation draft", description: "Save the completed draft or cancel to return to the quotation list." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const eWaybillListSteps = [
      { target: heading, title: "E-Waybills", description: "Every e-way bill is linked to one issued tax invoice and its lead, and is stored in your company workspace." },
      { target: find('[data-tour="ewaybill-generate"]'), title: "Add e-way bill", description: "Record an e-way bill you generated on the GST portal for an issued tax invoice." },
      { target: find('[data-tour="ewaybill-summary"]'), title: "Status at a glance", description: "See active, expired and cancelled bills, and active bills still missing a vehicle number. Bills expire by themselves after their valid-until date." },
      { target: find('[data-tour="ewaybill-search"]'), title: "Search", description: "Find a bill by e-way bill number, tax invoice ID, lead ID, customer or vehicle number. Select a value in the table to filter by it." },
      { target: find('[data-tour="ewaybill-filters"]'), title: "Filter", description: "Narrow the list by status, transport mode, who added it and the e-way bill date." },
      { target: find('[data-tour="ewaybill-table"]'), title: "E-way bill records", description: "Open Details to see the route and transporter, update transport details while the bill is active, or cancel it." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const proformaListSteps = [
      { target: heading, title: "Proforma invoices", description: "Review and manage the proforma invoices saved for your company." },
      { target: find('[data-tour="proforma-create"]'), title: "New proforma invoice", description: "Open the form to prepare a new proforma invoice." },
      { target: find(".introductions-panel .intro-filters"), title: "Find proforma invoices", description: "Filter the list by search text, status, currency and date. Clear resets those filters." },
      { target: find(".introductions-panel .table-scroll"), title: "Proforma invoice records", description: "Review dates, customer, linked quotation and lead, currency, total and status. Select View to open a record and change its status." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const proformaSteps = [
      { target: heading, title: "Generate proforma invoice", description: "Prepare a proforma invoice. It is saved to your company workspace and cannot be edited afterwards." },
      { target: section("Fetch from lead"), title: "Fetch from lead", description: "Search and load a lead to fill available customer details." },
      { target: section("Fetch from quotation"), title: "Fetch from quotation", description: "Load an existing quotation to carry its available details into this draft." },
      { target: section("Invoice header"), title: "Invoice header", description: "The invoice number is assigned when you save. Enter the date and payment and delivery terms." },
      { target: section("Reference details"), title: "Reference details", description: "Record related references and device details where applicable." },
      { target: section("Document type and currency"), title: "Document and currency", description: "Choose the document type and currency and enter the customer country." },
      { target: section("Customer details"), title: "Customer details", description: "Enter the customer, addresses, contact and place of supply." },
      { target: section("Items"), title: "Items", description: "Add or remove item rows and enter their quantities, rates, tax and amounts." },
      { target: section("Amount summary"), title: "Amount summary", description: "Enter and review the totals and tax amounts. Tax is not calculated automatically." },
      { target: section("Company information"), title: "Company information", description: "Review or enter the company contact and tax information." },
      { target: section("Bank details"), title: "Bank details", description: "Provide the bank details to include in the draft." },
      { target: section("Terms and conditions"), title: "Terms and conditions", description: "Add or remove the terms that apply to the draft." },
      { target: section("Authorized signatory"), title: "Authorized signatory", description: "Enter the signatory details and choose an uploaded signature stamp." },
      { target: find(".tax-invoice-actions"), title: "Save proforma invoice", description: "Save the proforma invoice or cancel to return to the list." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const taxSteps = [
      { target: heading, title: "Tax invoices", description: "Review, search and manage tax invoice records in this demo workspace." },
      { target: find(".invoice-records-panel .primary-button"), title: "New tax invoice", description: "Open the form to create a tax invoice draft." },
      { target: find(".invoice-list-actions"), title: "Invoice actions", description: "Export matching records as CSV or clear filters. PDF downloads, bulk invoicing and debtor balances are not connected." },
      { target: find(".invoice-list-filters"), title: "Find invoices", description: "Filter by invoice or customer, warranty status, financial year and date range." },
      { target: find(".invoice-records-panel .invoice-table-wrap"), title: "Invoice records", description: "Review the matching invoices and open a record for details." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const taxFormSteps = [
      { target: heading, title: "Create tax invoice", description: "Prepare a demo tax invoice draft. Tax calculation and PDF generation are not connected." },
      { target: section("Fetch from lead"), title: "Fetch from lead", description: "Search for a lead and load its available details into the invoice." },
      { target: section("Fetch from quotation"), title: "Fetch from quotation", description: "Load an existing quotation to reuse available details." },
      { target: section("Fetch from proforma invoice"), title: "Fetch from proforma", description: "Load an existing proforma invoice and review the copied details." },
      { target: section("Invoice header"), title: "Invoice header", description: "Enter the required invoice number and date, along with payment and delivery terms." },
      { target: section("Reference details"), title: "Reference details", description: "Add document references and device information where needed." },
      { target: section("Buyer’s order"), title: "Order and delivery", description: "Record buyer order, dispatch, tracking and warranty information; a tracking file can also be attached." },
      { target: section("Document type"), title: "Document and currency", description: "Choose the document type and currency and provide the customer country." },
      { target: section("Customer details"), title: "Customer details", description: "Enter the customer, billing, shipping and contact information." },
      { target: section("Items"), title: "Items", description: "Add invoice item rows and enter their details and amounts." },
      { target: section("Notes"), title: "Notes", description: "Add relevant notes to the draft." },
      { target: section("Amount summary"), title: "Amount summary", description: "Enter and review the amounts manually; this demo does not calculate tax totals." },
      { target: section("Company information"), title: "Company information", description: "Enter the company and contact details for this invoice." },
      { target: section("Bank details"), title: "Bank details", description: "Enter the bank details to include in the invoice." },
      { target: section("Terms & conditions"), title: "Terms and conditions", description: "Enter the invoice terms and add fields when needed." },
      { target: section("Authorized signatory"), title: "Authorized signatory", description: "Complete the signatory information and select an available signature stamp." },
      { target: find(".tax-invoice-actions"), title: "Save draft", description: "Save the invoice as a demo draft or cancel without saving." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const eInvoiceListSteps = [
      { target: heading, title: "E-Invoices", description: "Every e-invoice is linked to one issued tax invoice and its lead, and is stored in your company workspace." },
      { target: find('[data-tour="einvoice-generate"]'), title: "Generate e-invoice", description: "Register an e-invoice for an issued tax invoice that does not have one yet." },
      { target: find('[data-tour="einvoice-summary"]'), title: "Payment at a glance", description: "See how many e-invoices are paid, awaiting payment or overdue. Payment status follows the payments recorded against each tax invoice." },
      { target: find('[data-tour="einvoice-search"]'), title: "Search by ID", description: "Find an e-invoice by tax invoice ID, lead ID, e-invoice ID, customer or IRN. Select an ID in the table to filter by it." },
      { target: find('[data-tour="einvoice-filters"]'), title: "Filter", description: "Narrow the list by payment status, e-invoice status, who registered it and the registration date." },
      { target: find('[data-tour="einvoice-table"]'), title: "E-invoice records", description: "Open Details to see the IRN, acknowledgement, due date and payment, or to cancel an e-invoice." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const eInvoiceFormSteps = [
      { target: heading, title: "Generate e-invoice", description: "Choose an issued tax invoice. The lead, customer, amount and payment status come from that invoice." },
      { target: find('[data-tour="einvoice-invoice"]'), title: "Select the tax invoice", description: "Open the issued tax invoice dropdown and choose the invoice. The lead, customer, amount and payment status fill in from that invoice." },
      { target: find('[data-tour="einvoice-details"]'), title: "Registration details", description: "Optionally record the IRN and acknowledgement details. No government gateway is connected." },
      { target: find('[data-tour="einvoice-save"]'), title: "Register", description: "Register the e-invoice. An invoice can have only one active e-invoice." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const eWaybillFormSteps = [
      { target: heading, title: "Add e-way bill", description: "Choose an issued tax invoice. The lead, customer and amount come from that invoice." },
      { target: find('[data-tour="ewaybill-invoice"]'), title: "Select the tax invoice", description: "Open the issued tax invoice dropdown and choose the invoice. The lead, customer and amount fill in from that invoice." },
      { target: find('[data-tour="ewaybill-details"]'), title: "E-way bill details", description: "Enter the 12-digit number and date from the GST portal, plus validity and transport details. No government gateway is connected." },
      { target: find('[data-tour="ewaybill-save"]'), title: "Save", description: "Save the e-way bill. An invoice can have only one active e-way bill." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const challanSteps = [
      { target: heading, title: "Delivery challan", description: "Choose a lead or an issued tax invoice. Everything else is read from the database and filled in for you." },
      { target: find('[data-tour="challan-source"]'), title: "Lead and tax invoice", description: "Pick a lead to see only its issued invoices, or search invoices directly. Selecting an invoice loads its addresses, contact, goods and company details." },
      { target: find('[data-tour="challan-details"]'), title: "Challan details", description: "The challan number is assigned when you save. Earlier challans for the same invoice are listed here." },
      { target: section("Customer and delivery address"), title: "Customer and address", description: "Billing and shipping addresses and the contact come from the invoice or its lead. Edit anything before saving." },
      { target: section("Dispatch from"), title: "Dispatch from", description: "Company name, address and phone come from the invoice\u2019s company information." },
      { target: find('[data-tour="challan-items"]'), title: "Dispatch items", description: "Each row is an invoice line with the quantity still left to dispatch. Partial dispatches are allowed; you cannot exceed what is left." },
      { target: section("Authorized signatory"), title: "Authorized signatory", description: "Signatory name and title come from the invoice; choose a signature stamp for the PDF." },
      { target: find('[data-tour="challan-save"]'), title: "Save and print", description: "Save the challan to the database, then use the print dialog to save a PDF." },
      { target: find('[data-tour="challan-list"] .challan-list-filters'), title: "Find challans", description: "Search, filter by status, financial year or dates. Filters run on the server." },
      { target: find('[data-tour="challan-list"] .challan-table-wrap'), title: "All challans", description: "Reprint a challan, or cancel it with a reason to free its quantity for another challan." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const orderSteps = [
      { target: heading, title: "Order tracking", description: "Follow invoice-linked fulfillment and the progress of each order." },
      { target: find(".order-tracking-heading-actions"), title: "Create order", description: "Open the order form and link an issued tax invoice that has no order yet. Admins can also open the workflow configuration here." },
      { target: find(".order-tracking-kpis"), title: "Order summaries", description: "See totals by status and delayed orders. Select a card to filter the list." },
      { target: find(".order-tracking-filters"), title: "Order filters", description: "Search and narrow orders by status, stage, owner, dates and other available filters." },
      { target: find(".order-tracking-list .invoice-list-actions"), title: "List actions", description: "Export every order matching the filters as CSV, or clear the filters." },
      { target: find(".order-tracking-list .order-tracking-table-wrap"), title: "Orders", description: "Every row is read from the database. Open an order for its stages, linked challans, e-way bills, payments and history, or update its next stage." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const orderFormSteps = [
      { target: find(".order-tracking-dialog h2"), title: "Create order", description: "Create an order from an issued tax invoice. Its details are read from the database." },
      { target: dialogSection("Tax invoice"), title: "Tax invoice", description: "Search for and select an issued tax invoice. Only invoices without an order are listed." },
      { target: dialogSection("Order details"), title: "Order details", description: "Enter the order date, assignee, delivery and tracking details as applicable." },
      { target: dialogSection("Expected hours by stage"), title: "Expected hours", description: "Review expected hours and optional stages for this order before creating it." },
      { target: find(".order-tracking-dialog .modal-footer"), title: "Create order", description: "Create the order after selecting an invoice, or cancel to return to the list." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const candidates = page === "dashboard" ? dashboardSteps : page === "leads" ? leadsSteps : page === "journey" ? journeySteps : page === "outreach" ? outreachSteps : page === "outreach-form" ? outreachFormSteps : page === "quotation" ? quotationSteps : page === "quotation-form" ? quotationFormSteps : page === "einvoice" ? eInvoiceListSteps : page === "proforma" ? proformaListSteps : page === "ewaybill" ? eWaybillListSteps : page === "proforma-form" ? proformaSteps : page === "tax" ? taxSteps : page === "tax-form" ? taxFormSteps : page === "einvoice-form" ? eInvoiceFormSteps : page === "ewaybill-form" ? eWaybillFormSteps : page === "challan" ? challanSteps : page === "order" ? orderSteps : page === "order-form" ? orderFormSteps : [
      navigation && { target: navigation, title: "Explore your workspace", description: "Use navigation to open the modules available to you." },
      heading && { target: heading, title: "Your current page", description: "This heading tells you where you are in the workspace." },
      filter && { target: filter, title: "Find what you need", description: "Use the available search and filters to narrow the information on this page." },
      action && { target: action, title: "Page actions", description: `Use “${action.textContent?.trim().replace(/\s+/g, " ").slice(0, 60)}” to access this action.` },
    ].filter((step): step is TourStep => Boolean(step));
    if (!candidates.length) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIndex(0);
    setSteps(candidates);
  };

  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(storageKey) === "done"; } catch { /* Tour still works without storage. */ }
    if (!seen) {
      const frame = requestAnimationFrame(start);
      return () => cancelAnimationFrame(frame);
    }
  }, [storageKey]);

  useEffect(() => {
    if (replay !== lastReplay.current) {
      lastReplay.current = replay;
      start();
    }
  }, [replay]);

  const finish = () => {
    try { localStorage.setItem(storageKey, "done"); } catch { /* Storage may be unavailable. */ }
    setSteps([]);
    previousFocus.current?.focus();
  };

  useEffect(() => {
    const step = steps[index];
    if (!step) return;
    const target = (step.selector && document.querySelector<HTMLElement>(step.selector)) || step.target;
    target.scrollIntoView({ block: page === "general" ? "nearest" : "center", inline: "nearest" });
    const update = () => setRect(target.getBoundingClientRect());
    update();
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") finish(); };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [steps, index]);

  const step = steps[index];
  if (!step) return null;
  return (
    <div className="workspace-tour-layer">
      {rect && <div className="workspace-tour-highlight" aria-hidden="true" style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }} />}
      <div className={`workspace-tour-card${page !== "general" && rect && rect.top + rect.height / 2 > window.innerHeight / 2 ? " workspace-tour-card-top" : ""}`} role="dialog" aria-labelledby="workspace-tour-title" aria-describedby="workspace-tour-description" tabIndex={-1} ref={dialogRef}>
        <div className="workspace-tour-topline"><span>QUICK TOUR · {index + 1} / {steps.length}</span><button type="button" onClick={finish} aria-label="Close tour">×</button></div>
        <h2 id="workspace-tour-title">{step.title}</h2>
        <p id="workspace-tour-description">{step.description}</p>
        <div className="workspace-tour-actions"><button type="button" onClick={finish}>Skip tour</button><div>{index > 0 && <button type="button" onClick={() => setIndex(index - 1)}>Back</button>}<button type="button" className="primary-button" onClick={() => index === steps.length - 1 ? finish() : setIndex(index + 1)}>{index === steps.length - 1 ? "Done" : "Next"}</button></div></div>
      </div>
    </div>
  );
}
