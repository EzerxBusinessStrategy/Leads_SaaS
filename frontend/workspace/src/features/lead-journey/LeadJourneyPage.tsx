"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@crms/ui";
import type { DemoRecord } from "../workspace/mock-data";
import { TenantApiError } from "../workspace/tenant-api";
import { fetchLeadJourney, type JourneyEvent, type LeadJourney } from "./lead-journey-api";
import {
  buildStages,
  canArchive,
  dayLabel,
  dayOffset,
  formatDateTime,
  formatDay,
  journeyMoney,
  journeyState,
  kindInfo,
  leadDisplayName,
  money,
  paymentTone,
  statusTone,
  visibleEvents,
  type Stage,
  type StageKey,
  type Tone,
} from "./lead-journey-model";

type Outcome = { key: string; journey: LeadJourney | null; message: string };
type ListMode = "active" | "archived";

function Badge({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`einv-badge einv-badge--${tone}`}>{children}</span>;
}

function leadCreated(record: DemoRecord): string {
  return record.leadDetails?.createdAt ?? record.createdAt ?? "";
}

function LeadPicker({
  leads,
  selectedCode,
  onSelect,
}: {
  leads: DemoRecord[];
  selectedCode: string;
  onSelect: (code: string) => void;
}) {
  const [mode, setMode] = useState<ListMode>("active");
  const [query, setQuery] = useState("");
  const archivedCount = leads.filter((lead) => lead.journeyArchivedAt).length;
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return leads
      .filter((lead) => (mode === "archived" ? !!lead.journeyArchivedAt : !lead.journeyArchivedAt))
      .filter(
        (lead) =>
          !needle ||
          [lead.id, lead.name, lead.detail, lead.owner, lead.leadDetails?.organization ?? "", lead.leadDetails?.email ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(needle),
      )
      .sort((a, b) => leadCreated(b).localeCompare(leadCreated(a)));
  }, [leads, mode, query]);

  return (
    <aside className="panel lj-picker" aria-label="Choose a lead" data-tour="journey-select">
      <div className="lj-picker-head">
        <h2>Leads</h2>
        <div className="dashboard-segmented" role="group" aria-label="Journey list" data-tour="journey-archive">
          <button type="button" aria-pressed={mode === "active"} onClick={() => setMode("active")}>
            Active
          </button>
          <button type="button" aria-pressed={mode === "archived"} onClick={() => setMode("archived")}>
            Archived{archivedCount ? ` (${archivedCount})` : ""}
          </button>
        </div>
      </div>
      <label className="lj-search">
        <span className="sr-only">Search leads</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, company, code or owner"
          autoComplete="off"
        />
      </label>
      {visible.length === 0 ? (
        <p className="lj-picker-empty">
          {query
            ? "No leads match your search."
            : mode === "archived"
              ? "No archived journeys yet."
              : "No leads available. Create a lead to start a journey."}
        </p>
      ) : (
        <ul className="lj-lead-list">
          {visible.map((lead) => {
            const selected = lead.id === selectedCode;
            return (
              <li key={lead.id}>
                <button
                  type="button"
                  className={`lj-lead${selected ? " lj-lead--selected" : ""}`}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelect(lead.id)}
                >
                  <span className="lj-lead-main">
                    <strong>{lead.name}</strong>
                    <small>
                      {[lead.leadDetails?.organization, lead.id].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  <span className="lj-lead-side">
                    <Badge tone="registered">{lead.status}</Badge>
                    <small>{lead.owner}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

function StageTracker({
  stages,
  filter,
  onFilter,
}: {
  stages: Stage[];
  filter: StageKey | "all";
  onFilter: (key: StageKey | "all") => void;
}) {
  return (
    <section className="panel lj-stages-panel" aria-label="Journey progress" data-tour="journey-stages">
      <div className="lj-section-head">
        <h2>Progress</h2>
        {filter !== "all" && (
          <button type="button" className="text-action" onClick={() => onFilter("all")}>
            Show every step
          </button>
        )}
      </div>
      <ol className="lj-stages">
        {stages.map((stage) => {
          const stateText =
            stage.state === "locked"
              ? "Not in your plan"
              : stage.state === "none"
                ? "Not started"
                : stage.key === "lead"
                  ? "Captured"
                  : `${stage.count} record${stage.count === 1 ? "" : "s"}${
                      stage.done !== stage.count ? `, ${stage.done} completed` : ""
                    }`;
          const active = filter === stage.key;
          return (
            <li key={stage.key}>
              <button
                type="button"
                className={`lj-stage lj-stage--${stage.state}${active ? " lj-stage--active" : ""}`}
                aria-pressed={active}
                disabled={stage.state === "locked" || stage.state === "none"}
                onClick={() => onFilter(active ? "all" : stage.key)}
              >
                <span className="lj-stage-mark" aria-hidden="true">
                  {stage.state === "done" ? "✓" : stage.state === "started" ? "•" : ""}
                </span>
                <strong>{stage.label}</strong>
                <small>{stateText}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function MoneyCards({ journey }: { journey: LeadJourney }) {
  const summary = journey.money;
  if (!summary) {
    return (
      <p className="lj-note" data-tour="journey-money">
        Invoice and payment totals appear here once the sales documents module is part of your plan.
      </p>
    );
  }
  const hasValue = Number(summary.invoiced) > 0;
  const cards: Array<{ label: string; value: string; tone: Tone | null; hint: string }> = [
    { label: "Invoiced", value: summary.invoiced, tone: null, hint: "Issued tax invoices" },
    { label: "Received", value: summary.received, tone: "paid", hint: "Payments marked received" },
    { label: "Outstanding", value: summary.outstanding, tone: "partial", hint: "Still to collect" },
    {
      label: "Overdue",
      value: summary.overdue,
      tone: Number(summary.overdue) > 0 ? "overdue" : null,
      hint: summary.overdueCount
        ? `${summary.overdueCount} invoice${summary.overdueCount === 1 ? "" : "s"} past due`
        : "Nothing past due",
    },
  ];
  return (
    <section className="lj-money" aria-label="Money summary" data-tour="journey-money">
      {cards.map((card) => (
        <div key={card.label} className={`lj-money-card${card.tone ? ` lj-money-card--${card.tone}` : ""}`}>
          <span>{card.label}</span>
          <strong>{journeyMoney(card.value, summary.currency, hasValue)}</strong>
          <small>{card.hint}</small>
        </div>
      ))}
    </section>
  );
}

function EventCard({ event, journey }: { event: JourneyEvent; journey: LeadJourney }) {
  const info = kindInfo(event.kind);
  const offset = dayOffset(journey.lead.createdAt, event.at);
  const hasDetails = event.facts.length > 0;
  return (
    <li className={`lj-event lj-event--${event.kind}`}>
      <span className="lj-event-dot" aria-hidden="true">
        {info.glyph}
      </span>
      <article className="lj-event-card">
        <header>
          <div className="lj-event-title">
            <span className="lj-event-kind">{info.label}</span>
            <strong>{event.title}</strong>
            <code>{event.code}</code>
          </div>
          <Badge tone={statusTone(event.status)}>{event.status}</Badge>
        </header>
        <p className="lj-event-meta">
          <time dateTime={event.at}>{formatDateTime(event.at)}</time>
          {offset !== null && event.kind !== "lead" && <span className="lj-day">{dayLabel(offset)}</span>}
          {event.ownerName && <span>by {event.ownerName}</span>}
          {event.amount !== null && Number(event.amount) > 0 && (
            <strong className="lj-amount">{money(event.amount, event.currency, journey.defaultCurrency)}</strong>
          )}
        </p>
        {event.refs.length > 0 && (
          <p className="lj-refs">
            Linked to{" "}
            {event.refs.map((ref) => (
              <code key={`${ref.kind}-${ref.code}`}>{ref.code}</code>
            ))}
          </p>
        )}
        {event.payment && (
          <p className="lj-payment-state">
            <Badge tone={paymentTone(event.payment)}>
              {event.payment.overdue && event.payment.status !== "Paid" ? `${event.payment.status} · overdue` : event.payment.status}
            </Badge>
            <span>
              {money(event.payment.paid, event.currency, journey.defaultCurrency)} received ·{" "}
              {money(event.payment.outstanding, event.currency, journey.defaultCurrency)} due
            </span>
          </p>
        )}
        {hasDetails && (
          <details className="lj-details">
            <summary>Details</summary>
            <dl>
              {event.facts.map((fact) => (
                <div key={`${fact.label}-${fact.value}`}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        {info.href && (
          <Link className="lj-open" href={info.href}>
            Open {info.label.toLowerCase()} list
          </Link>
        )}
      </article>
    </li>
  );
}

function JourneyBody({
  journey,
  record,
  onOpen,
  onArchive,
  onRefresh,
}: {
  journey: LeadJourney;
  record: DemoRecord | undefined;
  onOpen: (record: DemoRecord) => void;
  onArchive: (lead: DemoRecord) => void;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<StageKey | "all">("all");
  const [newestFirst, setNewestFirst] = useState(false);
  const lead = journey.lead;
  const state = journeyState(journey);
  const stages = buildStages(journey);
  const events = visibleEvents(journey.events, filter, newestFirst);
  const name = leadDisplayName(lead);
  const age = dayOffset(lead.createdAt, journey.generatedAt);
  const details: Array<[string, string]> = [
    ["Owner", lead.ownerName],
    ["Source", lead.origin],
    ["Lead type", lead.leadDirection === "Outbound" ? "Outbound" : "Inbound"],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Purpose", lead.purpose],
    ["Created", formatDateTime(lead.createdAt)],
    ["Age", age === null ? "" : age === 0 ? "Today" : `${age} day${age === 1 ? "" : "s"}`],
    ["Next follow-up", lead.followUp ? `${lead.followUp.action} · ${formatDay(lead.followUp.date)}` : ""],
  ];
  return (
    <>
      <section className="panel lj-header" data-tour="journey-header">
        <div className="lj-header-top">
          <div>
            <p className="eyebrow">{lead.code}</p>
            <h2>{name}</h2>
            {lead.organization && lead.organization !== name && <p className="lj-org">{lead.organization}</p>}
          </div>
          <div className="lj-header-badges">
            <Badge tone="registered">{lead.status}</Badge>
            <Badge tone={state.tone}>{state.label}</Badge>
          </div>
        </div>
        <dl className="lj-facts">
          {details
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        <div className="lj-header-actions">
          {record && (
            <Button type="button" onClick={() => onOpen(record)}>
              Open lead
            </Button>
          )}
          <Button type="button" onClick={onRefresh}>
            Refresh
          </Button>
          {record && canArchive(journey) && (
            <Button className="primary-button" type="button" onClick={() => onArchive(record)}>
              Archive journey
            </Button>
          )}
          {lead.journeyArchivedAt && <span className="lj-note">Archived {formatDateTime(lead.journeyArchivedAt)}</span>}
        </div>
      </section>
      <StageTracker stages={stages} filter={filter} onFilter={setFilter} />
      <MoneyCards journey={journey} />
      <section className="panel lj-timeline-panel" data-tour="journey-timeline">
        <div className="lj-section-head">
          <div>
            <h2>Timeline</h2>
            <p className="dashboard-chart-subtitle">
              {journey.events.length} event{journey.events.length === 1 ? "" : "s"} in the order they were created
            </p>
          </div>
          <div className="dashboard-segmented" role="group" aria-label="Timeline order">
            <button type="button" aria-pressed={!newestFirst} onClick={() => setNewestFirst(false)}>
              Oldest first
            </button>
            <button type="button" aria-pressed={newestFirst} onClick={() => setNewestFirst(true)}>
              Newest first
            </button>
          </div>
        </div>
        {journey.truncated && (
          <p className="leads-data-banner" role="status">
            This lead has more records than can be shown here. The newest are included in each section; the progress
            counts above are complete.
          </p>
        )}
        <ol className="lj-timeline">
          {events.map((event) => (
            <EventCard key={`${event.kind}-${event.code}-${event.at}`} event={event} journey={journey} />
          ))}
        </ol>
        <p className="lj-note">
          Dates are record creation times. Orders appear without an amount so the invoice value is not counted twice.
        </p>
      </section>
    </>
  );
}

export function LeadJourneyPage({
  records,
  refreshKey,
  onOpen,
  onArchive,
}: {
  records: DemoRecord[];
  refreshKey: number;
  onOpen: (record: DemoRecord) => void;
  onArchive: (lead: DemoRecord) => void;
}) {
  const leads = useMemo(() => records.filter((record) => record.kind === "Lead"), [records]);
  const [selectedCode, setSelectedCode] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const requestKey = selectedCode ? `${selectedCode}:${reloadTick}:${refreshKey}` : "";

  useEffect(() => {
    if (!selectedCode) return;
    const controller = new AbortController();
    fetchLeadJourney(selectedCode, controller.signal)
      .then((journey) => setOutcome({ key: requestKey, journey, message: "" }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setOutcome({
          key: requestKey,
          journey: null,
          message: error instanceof TenantApiError ? error.message : "The lead journey could not be loaded.",
        });
      });
    return () => controller.abort();
  }, [selectedCode, requestKey]);

  const current = outcome && outcome.key === requestKey ? outcome : null;
  const record = leads.find((lead) => lead.id === selectedCode);

  return (
    <div className="lj-layout">
      <LeadPicker leads={leads} selectedCode={selectedCode} onSelect={setSelectedCode} />
      <div className="lj-main" aria-live="polite">
        {!selectedCode ? (
          <section className="panel lj-empty">
            <h2>Select a lead</h2>
            <p>
              Pick a lead on the left to see everything linked to it: outreach, quotations, proforma and tax invoices,
              payments, e-invoices, e-way bills, delivery challans and order tracking, in the order they happened.
            </p>
          </section>
        ) : !current ? (
          <section className="panel lj-empty" aria-busy="true">
            <div className="leads-skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <p>Loading the journey…</p>
          </section>
        ) : current.journey ? (
          <JourneyBody
            key={current.journey.lead.code}
            journey={current.journey}
            record={record}
            onOpen={onOpen}
            onArchive={(lead) => {
              onArchive(lead);
              setSelectedCode("");
            }}
            onRefresh={() => setReloadTick((value) => value + 1)}
          />
        ) : (
          <section className="panel lj-empty" role="alert">
            <h2>Journey unavailable</h2>
            <p>{current.message}</p>
            <Button type="button" onClick={() => setReloadTick((value) => value + 1)}>
              Try again
            </Button>
          </section>
        )}
      </div>
    </div>
  );
}