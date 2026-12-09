"use client";

import { useEffect, useRef, useState } from "react";

type TourStep = { target: HTMLElement; title: string; description: string; selector?: string };

export function WorkspaceTour({ storageKey, replay, page }: { storageKey: string; replay: number; page: "dashboard" | "leads" | "journey" | "outreach" | "outreach-form" | "quotation" | "quotation-form" | "general" }) {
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
      { target: find('[data-tour="leads-add"]'), title: "Add lead", description: "Open the lead form to enter a new lead and its details." },
      { target: find('.lead-table-scroll'), title: "Lead records", description: "Review contact, organization, origin, owner and status information. Scroll horizontally to see all columns." },
      { target: find('.lead-row-actions'), title: "Record actions", description: "Use View or Edit to open a lead, or move it to the recycle bin. Actions are shown for each row." },
      { target: find('.table-footer'), title: "Page through results", description: "See the displayed range and use Previous and Next to move between pages." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const journeySelect = find('[data-tour="journey-select"]');
    const journeySteps = [
      { target: heading, title: "Leads journey", description: "Follow a lead and its linked commercial records together in one place." },
      { target: find('[data-tour="journey-archive"]'), title: "Archive", description: "Switch between active and archived journeys. You can archive a completed journey after a demo tax invoice is generated or issued." },
      { target: journeySelect, title: "Choose a lead", description: "Select a lead to reveal its summary and linked records. You can select one now and continue the tour." },
      { target: journeySelect, selector: ".journey-summary", title: "Lead summary", description: "After you select a lead, this summary shows its name, owner, current status and number of linked documents." },
      { target: journeySelect, selector: ".journey-steps", title: "Journey timeline", description: "The selected lead and its linked introductions, quotations, proforma invoices and tax invoices appear here. Select an entry to view its details." },
      { target: journeySelect, selector: ".journey-footer", title: "Journey status", description: "The selected journey shows whether it is in progress or has a generated or issued demo tax invoice. Eligible completed journeys can be archived here." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const outreachSteps = [
      { target: heading, title: "Sales outreach", description: "Review saved outreach records and prepare personalized introductions for customers." },
      { target: find('[data-tour="outreach-create"]'), title: "New outreach", description: "Open the outreach form to prepare a new message, with an optional link to a lead." },
      { target: find(".sales-outreach-list .intro-filters"), title: "Search and dates", description: "Search by outreach number or customer information, and narrow results by date. Clear resets these filters." },
      { target: find(".sales-outreach-list .table-scroll"), title: "Outreach records", description: "Review the recipient, subject, amount and status of saved outreach records. Use View on a row to open its details." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const outreachFormSteps = [
      { target: heading, title: "Create sales outreach", description: "Prepare a personalized message and review it before opening an email draft." },
      { target: section("Lead (optional)"), title: "Link a lead", description: "Search for a lead by name or contact details to fill recipient fields. You can still edit those fields." },
      { target: section("Company letterhead"), title: "Company letterhead", description: "Admins can upload header and footer images for the visual preview. These images are not included in the mail draft." },
      { target: section("Reference"), title: "Reference and subject", description: "Enter the outreach number, date, salutation and email subject." },
      { target: section("Recipient"), title: "Recipient", description: "Enter the customer name and email, along with any organization, mobile or contact details." },
      { target: section("Email message"), title: "Email message", description: "Write the message that will appear in the email draft." },
      { target: section("Email signature"), title: "Email signature", description: "Edit the signature for this outreach message." },
      { target: section("Commercial details"), title: "Commercial details", description: "Add the price, currency and included items. Admins can save these as workspace defaults." },
      { target: section("Document library"), title: "Document links", description: "Select document links to include in the email. Admins can manage the workspace link library." },
      { target: section("Internal notes"), title: "Internal notes", description: "Keep notes for the workspace; these are not included in the email." },
      { target: find(".sales-outreach-preview"), title: "Live preview", description: "See the message update as you edit. The letterhead is shown here for preview only." },
      { target: find('[data-tour="outreach-save"]'), title: "Save", description: "Save the outreach record as a demo draft so it appears in the outreach list." },
      { target: find('[data-tour="outreach-preview-action"]'), title: "Preview", description: "Move to the live email preview on this page." },
      { target: find('[data-tour="outreach-send"]'), title: "Send mail", description: "Open a text-and-links draft in your email app. Workspace email delivery is not connected." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const quotationSteps = [
      { target: heading, title: "Quotations", description: "Review and manage quotation drafts created in this demo workspace." },
      { target: find('[data-tour="quotation-create"]'), title: "Generate quotation", description: "Open the form to prepare a new quotation draft." },
      { target: find(".introductions-panel .intro-filters"), title: "Find quotations", description: "Filter the list by search text, status, currency and date. Clear resets those filters." },
      { target: find(".introductions-panel .table-scroll"), title: "Quotation records", description: "Review quotation dates, customer, currency, total and status. Select View to open a record." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const quotationFormSteps = [
      { target: heading, title: "Generate quotation", description: "Complete the sections below to save a quotation draft in this demo workspace." },
      { target: section("Related lead"), title: "Related lead", description: "Optionally link this quotation to a lead so the records appear together in its journey." },
      { target: section("Quotation details"), title: "Quotation details", description: "Enter the quotation number, date and expiry date." },
      { target: section("Document type and currency"), title: "Document and currency", description: "Set the customer country and the document and currency details available in this form." },
      { target: section("Customer details"), title: "Customer details", description: "Enter the customer, billing and shipping addresses, place of supply and contact details." },
      { target: section("Items"), title: "Items", description: "Add products or services with quantities, rates, tax and discount details. You can add or remove item rows." },
      { target: section("Notes"), title: "Notes", description: "Add any additional notes needed for the quotation." },
      { target: section("Amount summary"), title: "Amount summary", description: "Enter the subtotal, taxes, discount, adjustment and grand total. Check the amounts before saving." },
      { target: section("Company information"), title: "Company information", description: "Enter the company details to include with the quotation." },
      { target: section("Bank details"), title: "Bank details", description: "Enter the payment and bank details for this draft." },
      { target: section("Terms and conditions"), title: "Terms and conditions", description: "Add or remove the terms to include in the quotation." },
      { target: section("Authorized signatory"), title: "Authorized signatory", description: "Provide the signatory details for the quotation." },
      { target: find(".tax-invoice-actions"), title: "Save quotation draft", description: "Save the completed draft or cancel to return to the quotation list." },
    ].filter((step): step is TourStep => Boolean(step.target));
    const candidates = page === "dashboard" ? dashboardSteps : page === "leads" ? leadsSteps : page === "journey" ? journeySteps : page === "outreach" ? outreachSteps : page === "outreach-form" ? outreachFormSteps : page === "quotation" ? quotationSteps : page === "quotation-form" ? quotationFormSteps : [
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
