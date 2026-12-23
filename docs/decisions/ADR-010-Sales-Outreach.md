# ADR-010: Stored sales outreach with per-company letterhead settings

Status: accepted (2026-12-22)

## Context

Sales Outreach (introductions) was a browser-only composer: records lived in memory, the outreach number was
typed by the user, and the letterhead, default commercial block and attachment library were kept in browser
local storage. A company needs outreach saved to the database, visible after a refresh and on the lead
journey, and company-wide settings shared by every browser.

## Decision

- Store outreach in `app.sales_outreach` and settings in `app.sales_outreach_settings` (migration `0035`,
  reference `backend/database/072`) behind service-role `public.tenant_outreach*` RPCs, using the pattern from
  quotations (ADR-008): tenant context set inside each RPC, forced RLS, per-tenant numbering under an advisory
  lock, trigram search.
- The outreach number (`OUT-000001`) is assigned by the database on the first save. The form shows it
  read-only and the first save creates the record; later saves update the same record.
- An outreach is editable until it is marked Sent. Status only moves forward: Draft -> Email draft opened ->
  Sent. A Sent record is locked, and records are never deleted. Saving replaces the editable content; the
  attached documents are a snapshot of the library entries chosen at save time.
- The platform does not send email. Send mail saves the outreach with status "Email draft opened" and then
  opens the user's mail app through `mailto:`. "Sent" is a manual mark made from the record details and is
  not proof of delivery.
- Letterhead header and footer images are stored as bounded data URLs (at most about 280,000 characters each
  after the browser resizes them) in the settings row and are served only through the authenticated API;
  there is no public file URL. Settings saves are partial: only the keys sent are changed.
- API: `GET/POST /api/v1/tenant/sales-outreach`, `PATCH .../sales-outreach/:code`,
  `POST .../sales-outreach/:code/status` (only `Sent`) and `GET/PATCH .../sales-outreach-settings` (module
  `sales-documents`; writes use the subscription and usage write gate from ADR-007). The browser calls them
  only through the Next BFF routes under `/api/tenant/`.

## Consequences

- Real email delivery, delivery tracking, open tracking and private file storage for attachments are not
  implemented; attachments are links.
- Saved outreach is owned by the company administrator account that saved it; there is no per-user outreach
  permission yet.
- The workspace preloads at most the 200 most recent outreach records for the lead journey and record
  details; the Sales Outreach list itself pages on the server.
- Other workspace preferences (users, appearance, order tracking workflow) are still browser-local.