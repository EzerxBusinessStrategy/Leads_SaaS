"use client";

import { useMemo, useState } from "react";
import type { DemoRecord } from "./mock-data";
import "./analysis-report.css";

const salesKinds = ["Quotation", "Proforma invoice", "Tax invoice", "Credit note"];
const stages = ["Pending", "Contacted", "Qualified", "Demonstration", "Documentation", "Negotiation", "Quotation", "Converted"];
const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort();
const dateOf = (record: DemoRecord) => record.kind === "Lead"
  ? record.leadDetails?.createdAt?.slice(0, 10)
  : (record.issuedAt ?? record.createdAt ?? record.quotation?.date)?.slice(0, 10);
const sum = (records: DemoRecord[]) => records.reduce((total, record) => total + record.amount, 0);

export function AnalysisReport({ type, records, currency, onExport, onOpen }: {
  type: "leads" | "sales";
  records: DemoRecord[];
  currency: string;
  onExport: (records: DemoRecord[]) => void;
  onOpen: (record: DemoRecord) => void;
}) {
  const isLead = type === "leads";
  const [period, setPeriod] = useState("all");
  const [source, setSource] = useState("");
  const [stage, setStage] = useState("");
  const [owner, setOwner] = useState("");
  const [product, setProduct] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState(currency);
  const [advanced, setAdvanced] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minimum, setMinimum] = useState("");
  const [maximum, setMaximum] = useState("");
  const [chart, setChart] = useState<"line" | "bar">("line");
  const base = useMemo(() => records.filter((record) => isLead ? record.kind === "Lead" : salesKinds.includes(record.kind)), [records, isLead]);
  const recordCurrency = (record: DemoRecord) => record.quotation?.currency || currency;
  const money = (value: number) => new Intl.NumberFormat(selectedCurrency === "INR" ? "en-IN" : "en", { style: "currency", currency: selectedCurrency, minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(value);
  const filtered = base.filter((record) => {
    const date = dateOf(record);
    let earliest = from;
    let latest = to;
    if (period !== "all") {
      const cutoff = new Date();
      const today = cutoff.toISOString().slice(0, 10);
      cutoff.setMonth(cutoff.getMonth() - Number(period));
      const periodStart = cutoff.toISOString().slice(0, 10);
      if (!earliest || periodStart > earliest) earliest = periodStart;
      if (!latest || today < latest) latest = today;
    }
    return (!earliest || Boolean(date && date >= earliest)) && (!latest || Boolean(date && date <= latest)) &&
      (!source || record.leadDetails?.origin === source) && (!stage || record.status === stage) &&
      (!owner || record.owner === owner) && (!product || record.leadDetails?.requestFor === product) &&
      (!documentType || record.kind === documentType) && (isLead || recordCurrency(record) === selectedCurrency) &&
      (minimum === "" || record.amount >= Number(minimum)) && (maximum === "" || record.amount <= Number(maximum));
  });
  const converted = filtered.filter((record) => record.status === "Converted");
  const open = filtered.filter((record) => !["Converted", "Lost", "Closed", "Archived", "Deleted"].includes(record.status));
  const invoices = filtered.filter((record) => record.kind === "Tax invoice" && record.status === "Issued");
  const credits = filtered.filter((record) => record.kind === "Credit note" && record.status === "Issued");
  const quotations = filtered.filter((record) => record.kind === "Quotation");
  const chartRecords = isLead ? filtered : invoices;
  const dated = chartRecords.filter((record) => dateOf(record));
  const datedMonths = unique(dated.map((record) => dateOf(record)!.slice(0, 7)).filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month)));
  const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  const lastMonth = datedMonths.length ? monthIndex(datedMonths[datedMonths.length - 1]!) : 0;
  const firstMonth = datedMonths.length ? Math.min(monthIndex(datedMonths[0]!), period === "all" && !from && !to ? lastMonth - 5 : lastMonth) : 0;
  const months = datedMonths.length ? Array.from({ length: lastMonth - firstMonth + 1 }, (_, index) => {
    const month = firstMonth + index;
    return `${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, "0")}`;
  }) : [];
  const chartRows = months.map((month) => {
    const monthly = dated.filter((record) => dateOf(record)!.startsWith(month));
    return { label: month, value: isLead ? monthly.length : sum(monthly), second: isLead ? monthly.filter((record) => record.status === "Converted").length : 0 };
  });
  const breakdown = isLead
    ? [...stages, ...unique(filtered.map((record) => record.status)).filter((status) => !stages.includes(status))].map((label) => ({ label, value: filtered.filter((record) => record.status === label).length }))
    : salesKinds.map((label) => ({ label, value: sum(filtered.filter((record) => record.kind === label)) }));
  const sources = unique(filtered.map((record) => record.leadDetails?.origin || "Unknown")).map((label) => {
    const items = filtered.filter((record) => (record.leadDetails?.origin || "Unknown") === label);
    return { label, count: items.length, converted: items.filter((record) => record.status === "Converted").length };
  });
  const maxBar = Math.max(1, ...breakdown.map((item) => item.value));
  const sourceColors = ["var(--workspace-accent)", "#7196cb", "#16825b", "#b7c5d4", "#8c78ac", "#bd9161"];
  let sourceOffset = 0;
  const sourceGradient = sources.map((row, index) => {
    const start = sourceOffset;
    sourceOffset += row.count / filtered.length * 100;
    return `${sourceColors[index % sourceColors.length]} ${start}% ${sourceOffset}%`;
  }).join(", ");
  const metrics = isLead ? [
    ["Total leads", String(filtered.length), "Matching records"],
    ["Open leads", String(open.length), "Current pipeline"],
    ["Converted", String(converted.length), "Current status"],
    ["Conversion rate", `${filtered.length ? (converted.length / filtered.length * 100).toFixed(1) : "0"}%`, "Converted ÷ total"],
    ["Pipeline value", money(sum(open)), "Open lead estimates"],
  ] : [
    ["Issued invoice value", money(sum(invoices)), "Recorded amounts"],
    ["Tax invoices", String(invoices.length), "Issued invoices"],
    ["Quotation value", money(sum(quotations)), "All quotation statuses"],
    ["Issued credit notes", money(sum(credits)), "Recorded amounts"],
    ["Avg. issued invoice", money(invoices.length ? sum(invoices) / invoices.length : 0), "Per issued invoice"],
  ];
  const reset = () => { setPeriod("all"); setSource(""); setStage(""); setOwner(""); setProduct(""); setDocumentType(""); setSelectedCurrency(currency); setFrom(""); setTo(""); setMinimum(""); setMaximum(""); };

  return <div className="analysis-report">
    <header className="analysis-heading">
      <div><p className="analysis-eyebrow">Reports &amp; Analytics / {isLead ? "Leads" : "Sales"}</p><h1>{isLead ? "Lead Report" : "Sales Report"}</h1><p>{isLead ? "Monitor lead generation, conversion and pipeline performance." : "Analyze commercial documents and issued invoice activity."}</p></div>
      <button type="button" className="analysis-export" onClick={() => onExport(filtered)}>↓ Export CSV</button>
    </header>
    <div className="analysis-filters" aria-label="Report filters">
      <label><span className="sr-only">Date range</span><select value={period} onChange={(event) => setPeriod(event.target.value)}><option value="all">All time</option><option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option></select></label>
      {isLead ? <>
        <Filter label="Lead source" value={source} options={unique(base.map((record) => record.leadDetails?.origin ?? ""))} onChange={setSource} />
        <Filter label="Stage" value={stage} options={unique(base.map((record) => record.status))} onChange={setStage} />
        <Filter label="Owner" value={owner} options={unique(base.map((record) => record.owner))} onChange={setOwner} />
        <Filter label="Product" value={product} options={unique(base.map((record) => record.leadDetails?.requestFor ?? ""))} onChange={setProduct} />
      </> : <>
        <Filter label="Document type" value={documentType} options={salesKinds} onChange={setDocumentType} />
        <Filter label="Sales owner" value={owner} options={unique(base.map((record) => record.owner))} onChange={setOwner} />
        <label><span className="sr-only">Currency</span><select value={selectedCurrency} onChange={(event) => setSelectedCurrency(event.target.value)}>{unique([currency, ...base.map(recordCurrency)]).map((code) => <option key={code} value={code}>{code}</option>)}</select></label>
      </>}
      <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>☷ Advanced</button>
      <button type="button" onClick={reset}>Clear filters</button>
    </div>
    {advanced && <div className="analysis-advanced">
      <label>From date<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>To date<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <label>Minimum value<input type="number" min="0" value={minimum} onChange={(event) => setMinimum(event.target.value)} /></label>
      <label>Maximum value<input type="number" min="0" value={maximum} onChange={(event) => setMaximum(event.target.value)} /></label>
    </div>}
    <div className="analysis-metrics">{metrics.map(([label, value, note]) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</div>
    <div className="analysis-chart-grid">
      <section className="analysis-card"><div className="analysis-card-heading"><div><h2>{isLead ? "Lead generation & conversion" : "Monthly issued invoice value"}</h2><p>{isLead ? "Leads by creation month" : `Recorded amount (${selectedCurrency})`}</p></div><div className="analysis-chart-toggle" aria-label="Chart display"><button type="button" aria-pressed={chart === "line"} onClick={() => setChart("line")}>Line</button><button type="button" aria-pressed={chart === "bar"} onClick={() => setChart("bar")}>Bar</button></div></div>
        {chartRows.length ? <TrendChart rows={chartRows} chart={chart} isLead={isLead} /> : <p className="analysis-empty">No dated records match these filters.</p>}
        <div className="analysis-legend"><span><i />{isLead ? "New leads" : "Issued invoices"}</span>{isLead && <span><i className="is-green" />Currently converted</span>}</div>
        <p className="analysis-caption">{isLead ? "Conversion reflects each lead’s current status, grouped by creation month." : "Only issued invoices with a recorded date are plotted."} Months without matching dated demo records are shown as zero. {chartRecords.length - dated.length > 0 && `${chartRecords.length - dated.length} undated ${isLead ? "lead(s)" : "issued invoice(s)"} excluded from the chart.`}</p>
      </section>
      <section className="analysis-card"><div className="analysis-card-heading"><div><h2>{isLead ? "Lead pipeline" : "Commercial document value"}</h2><p>{isLead ? "Number of records by current stage" : `Recorded amounts (${selectedCurrency}), all statuses`}</p></div></div><div className="analysis-breakdown">{breakdown.map((item) => <div key={item.label}><div><span>{item.label}</span><strong>{isLead ? item.value : money(item.value)}</strong></div><div className="analysis-track"><span className={item.label === "Converted" ? "is-green" : ""} style={{ width: `${item.value / maxBar * 100}%` }} /></div></div>)}</div></section>
    </div>
    {isLead ? <div className="analysis-chart-grid">
      <section className="analysis-card"><div className="analysis-card-heading"><div><h2>Lead funnel</h2><p>Historical cohort progression</p></div></div><p className="analysis-empty">Stage history is not available for these demo leads, so funnel progression cannot be calculated.</p></section>
      <section className="analysis-card"><div className="analysis-card-heading"><div><h2>Lead sources</h2><p>Acquisition channel distribution</p></div></div>{sources.length ? <div className="analysis-source-layout"><div className="analysis-donut" style={{ background: `conic-gradient(${sourceGradient})` }}><div><strong>{filtered.length}</strong><span>Total leads</span></div></div><ul>{sources.map((row, index) => <li key={row.label}><span><i style={{ background: sourceColors[index % sourceColors.length] }} />{row.label}</span><strong>{row.count}</strong></li>)}</ul></div> : <p className="analysis-empty">No leads match these filters.</p>}</section>
    </div> : <section className="analysis-card"><h2>Product &amp; service performance</h2><p className="analysis-caption">Product totals are unavailable because the demo documents do not have consistent structured line items.</p></section>}
    {isLead && <section className="analysis-card analysis-table-card"><div className="analysis-card-heading"><div><h2>Lead source performance</h2><p>Current conversion by acquisition source</p></div><span>Summary view</span></div><div className="analysis-table-wrap"><table><thead><tr><th>Source</th><th>Leads</th><th>Converted</th><th>Conversion</th></tr></thead><tbody>{sources.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.count}</td><td>{row.converted}</td><td>{(row.converted / row.count * 100).toFixed(1)}%</td></tr>)}</tbody></table>{!sources.length && <p className="analysis-empty">No leads match these filters.</p>}</div></section>}
    <section className="analysis-card analysis-table-card"><div className="analysis-card-heading"><div><h2>{isLead ? "Lead details" : "Commercial document details"}</h2><p>{filtered.length} matching records</p></div><span>Open a record for details</span></div><div className="analysis-table-wrap"><table><thead><tr><th>Record</th><th>{isLead ? "Source" : "Document type"}</th><th>Status</th><th>Owner</th><th>Value</th></tr></thead><tbody>{filtered.map((record) => <tr key={`${record.kind}-${record.id}`}><th scope="row"><button type="button" onClick={() => onOpen(record)}>{record.name}<small>{record.id}</small></button></th><td>{isLead ? record.leadDetails?.origin || "Unknown" : record.kind}</td><td>{record.status}</td><td>{record.owner}</td><td>{money(record.amount)}</td></tr>)}</tbody></table>{!filtered.length && <p className="analysis-empty">No records match these filters. Clear filters to see more.</p>}</div></section>
    <p className="analysis-caption">Demo records only. {isLead ? "Stage history is unavailable, so a historical funnel cannot be calculated." : "Amounts are recorded document values; tax, credits and currency conversion are not calculated here. Records without a currency use the workspace currency. Date filters exclude undated records."}</p>
  </div>;
}

function Filter({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <label><span className="sr-only">{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">{label}: All</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
}

function TrendChart({ rows, chart, isLead }: { rows: Array<{ label: string; value: number; second: number }>; chart: "line" | "bar"; isLead: boolean }) {
  const maximum = Math.max(1, ...rows.map((row) => Math.max(row.value, row.second)));
  const roughStep = maximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const step = isLead ? Math.max(1, Math.ceil(roughStep)) : (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
  const axisMaximum = Math.ceil(maximum / step) * step;
  const tickCount = Math.round(axisMaximum / step);
  const x = (index: number) => 52 + (index + 0.5) * 320 / rows.length;
  const y = (value: number) => 150 - value / axisMaximum * 120;
  const points = (key: "value" | "second") => rows.map((row, index) => `${x(index)},${y(row[key])}`).join(" ");
  const barWidth = Math.min(20, 220 / rows.length);
  const labelEvery = Math.max(1, Math.ceil(rows.length / 8));
  const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en", { month: "short", year: "2-digit", timeZone: "UTC" });
  return <svg className="analysis-chart" viewBox="0 0 400 190" role="img" aria-label={isLead ? "Lead creation and current conversions by month" : "Issued invoice value by month"}>
    {Array.from({ length: tickCount + 1 }, (_, tick) => <g key={tick}><line x1="52" x2="372" y1={y(tick * step)} y2={y(tick * step)} className="analysis-gridline" /><text x="46" y={y(tick * step) + 3} textAnchor="end">{Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(tick * step)}</text></g>)}
    {chart === "line" ? <><polygon points={`${x(0)},150 ${points("value")} ${x(rows.length - 1)},150`} className="analysis-area" /><polyline points={points("value")} className="analysis-line" />{isLead && <polyline points={points("second")} className="analysis-line is-green" />}{rows.map((row, index) => <g key={row.label}><circle cx={x(index)} cy={y(row.value)} r="3" className="analysis-dot"><title>{`${monthLabel(row.label)}: ${row.value}`}</title></circle>{isLead && <circle cx={x(index)} cy={y(row.second)} r="2.5" className="analysis-dot is-green"><title>{`${monthLabel(row.label)} converted: ${row.second}`}</title></circle>}</g>)}</> : rows.map((row, index) => <g key={row.label}><rect x={x(index) - (isLead ? barWidth : barWidth / 2)} y={y(row.value)} width={barWidth} height={150 - y(row.value)} rx="1" className="analysis-bar-fill"><title>{`${monthLabel(row.label)}: ${row.value}`}</title></rect>{isLead && <rect x={x(index) + 1} y={y(row.second)} width={barWidth} height={150 - y(row.second)} rx="1" className="analysis-bar-fill is-green"><title>{`${monthLabel(row.label)} converted: ${row.second}`}</title></rect>}</g>)}
    {rows.map((row, index) => (index % labelEvery === 0 || index === rows.length - 1) && <text key={row.label} x={x(index)} y="170" textAnchor="middle">{monthLabel(row.label)}</text>)}
  </svg>;
}
