"use client";

import { useMemo, useState } from "react";
import { productTotals } from "../reports/reports-items";
import { formatMinorMoney, recordAmountMinor, sumMinor, type ReportRecord } from "../reports/reports-money";
import { TrendChart } from "./AnalysisChart";
import "./analysis-report.css";

const salesKinds = ["Quotation", "Proforma invoice", "Tax invoice"];
const stages = ["Pending", "Contacted", "Qualified", "Demonstration", "Documentation", "Negotiation", "Quotation", "Converted"];
const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort();
const dateOf = (record: ReportRecord) =>
  record.kind === "Lead"
    ? record.leadDetails?.createdAt?.slice(0, 10)
    : (record.issuedAt ?? record.createdAt ?? record.quotation?.date)?.slice(0, 10);

export function AnalysisReport({
  type,
  records,
  currency,
  generatedAt,
  truncated,
  unavailable,
  onExport,
  onOpen,
}: {
  type: "leads" | "sales";
  records: ReportRecord[];
  currency: string;
  generatedAt?: string | undefined;
  truncated?: boolean | undefined;
  unavailable?: string | undefined;
  onExport: (records: ReportRecord[]) => void;
  onOpen: (record: ReportRecord) => void;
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
  const base = useMemo(
    () => records.filter((record) => (isLead ? record.kind === "Lead" : salesKinds.includes(record.kind))),
    [records, isLead],
  );
  const recordCurrency = (record: ReportRecord) => record.quotation?.currency || currency;
  const money = (value: bigint) => formatMinorMoney(value, isLead ? currency : selectedCurrency);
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
    const amount = recordAmountMinor(record);
    const minMinor = minimum === "" ? null : Number(minimum);
    const maxMinor = maximum === "" ? null : Number(maximum);
    return (
      (!earliest || Boolean(date && date >= earliest)) &&
      (!latest || Boolean(date && date <= latest)) &&
      (!source || record.leadDetails?.origin === source) &&
      (!stage || record.status === stage) &&
      (!owner || record.owner === owner) &&
      (!product || record.leadDetails?.requestFor === product) &&
      (!documentType || record.kind === documentType) &&
      (isLead || recordCurrency(record) === selectedCurrency) &&
      (minMinor === null || amount >= BigInt(Math.round(minMinor * 100))) &&
      (maxMinor === null || amount <= BigInt(Math.round(maxMinor * 100)))
    );
  });
  const converted = filtered.filter((record) => record.status === "Converted");
  const open = filtered.filter((record) => !["Converted", "Lost", "Closed", "Archived", "Deleted"].includes(record.status));
  const invoices = filtered.filter((record) => record.kind === "Tax invoice" && record.status === "Issued");
  const quotations = filtered.filter((record) => record.kind === "Quotation");
  const issuedProformas = filtered.filter((record) => record.kind === "Proforma invoice" && record.status === "Issued");
  const chartRecords = isLead ? filtered : invoices;
  const dated = chartRecords.filter((record) => dateOf(record));
  const datedMonths = unique(
    dated.map((record) => dateOf(record)!.slice(0, 7)).filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month)),
  );
  const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  const lastMonth = datedMonths.length ? monthIndex(datedMonths[datedMonths.length - 1]!) : 0;
  const firstMonth = datedMonths.length
    ? Math.min(monthIndex(datedMonths[0]!), period === "all" && !from && !to ? lastMonth - 5 : lastMonth)
    : 0;
  const months = datedMonths.length
    ? Array.from({ length: lastMonth - firstMonth + 1 }, (_, index) => {
        const month = firstMonth + index;
        return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;
      })
    : [];
  const chartRows = months.map((month) => {
    const monthly = dated.filter((record) => dateOf(record)!.startsWith(month));
    const value = isLead ? monthly.length : Number(sumMinor(monthly)) / 100;
    const second = isLead ? monthly.filter((record) => record.status === "Converted").length : 0;
    return {
      label: month,
      value,
      second,
      display: isLead ? `${monthly.length} new lead${monthly.length === 1 ? "" : "s"}` : money(sumMinor(monthly)),
      secondDisplay: isLead ? `${second} currently converted` : undefined,
    };
  });
  const breakdown = isLead
    ? [...stages, ...unique(filtered.map((record) => record.status)).filter((status) => !stages.includes(status))].map(
        (label) => ({ label, value: filtered.filter((record) => record.status === label).length, money: 0n }),
      )
    : salesKinds.map((label) => ({
        label,
        value: Number(sumMinor(filtered.filter((record) => record.kind === label))) / 100,
        money: sumMinor(filtered.filter((record) => record.kind === label)),
      }));
  const sources = unique(filtered.map((record) => record.leadDetails?.origin || "Unknown")).map((label) => {
    const items = filtered.filter((record) => (record.leadDetails?.origin || "Unknown") === label);
    return { label, count: items.length, converted: items.filter((record) => record.status === "Converted").length };
  });
  const products = productTotals(invoices.map((record) => record.invoiceDetails));
  const maxBar = Math.max(1, ...breakdown.map((item) => item.value));
  const maxProduct = products[0]?.amount ?? 1n;
  const sourceColors = ["var(--workspace-accent)", "#7196cb", "#16825b", "#b7c5d4", "#8c78ac", "#bd9161"];
  let sourceOffset = 0;
  const sourceGradient = sources
    .map((row, index) => {
      const start = sourceOffset;
      sourceOffset += filtered.length ? (row.count / filtered.length) * 100 : 0;
      return `${sourceColors[index % sourceColors.length]} ${start}% ${sourceOffset}%`;
    })
    .join(", ");
  const metrics = isLead
    ? [
        ["Total leads", String(filtered.length), "Matching live records"],
        ["Open leads", String(open.length), "Current pipeline"],
        ["Converted", String(converted.length), "Current status"],
        ["Conversion rate", `${filtered.length ? ((converted.length / filtered.length) * 100).toFixed(1) : "0"}%`, "Converted ÷ total"],
        ["Pipeline value", money(sumMinor(open)), "Open lead estimates"],
      ]
    : [
        ["Issued invoice value", money(sumMinor(invoices)), "Issued tax invoices"],
        ["Tax invoices", String(invoices.length), "Issued invoices"],
        ["Quotation value", money(sumMinor(quotations)), "All quotation statuses"],
        ["Issued proforma value", money(sumMinor(issuedProformas)), "Issued proforma invoices"],
        ["Avg. issued invoice", money(invoices.length ? sumMinor(invoices) / BigInt(invoices.length) : 0n), "Per issued invoice"],
      ];
  const reset = () => {
    setPeriod("all");
    setSource("");
    setStage("");
    setOwner("");
    setProduct("");
    setDocumentType("");
    setSelectedCurrency(currency);
    setFrom("");
    setTo("");
    setMinimum("");
    setMaximum("");
  };

  return (
    <div className="analysis-report">
      <header className="analysis-heading">
        <div>
          <p className="analysis-eyebrow">Reports &amp; Analytics / {isLead ? "Leads" : "Sales"}</p>
          <h1>{isLead ? "Lead Report" : "Sales Report"}</h1>
          <p>
            {isLead
              ? "Monitor lead generation, conversion and pipeline performance."
              : "Analyze commercial documents and issued invoice activity."}
          </p>
        </div>
        <button type="button" className="analysis-export" onClick={() => onExport(filtered)}>
          ↓ Export CSV
        </button>
      </header>
      {unavailable && <p className="analysis-caption" role="status">{unavailable}</p>}
      <div className="analysis-filters" aria-label="Report filters">
        <label>
          <span className="sr-only">Date range</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="all">All time</option>
            <option value="3">Last 3 months</option>
            <option value="6">Last 6 months</option>
            <option value="12">Last 12 months</option>
          </select>
        </label>
        {isLead ? (
          <>
            <Filter label="Lead source" value={source} options={unique(base.map((record) => record.leadDetails?.origin ?? ""))} onChange={setSource} />
            <Filter label="Stage" value={stage} options={unique(base.map((record) => record.status))} onChange={setStage} />
            <Filter label="Owner" value={owner} options={unique(base.map((record) => record.owner))} onChange={setOwner} />
            <Filter label="Product" value={product} options={unique(base.map((record) => record.leadDetails?.requestFor ?? ""))} onChange={setProduct} />
          </>
        ) : (
          <>
            <Filter label="Document type" value={documentType} options={salesKinds} onChange={setDocumentType} />
            <Filter label="Sales owner" value={owner} options={unique(base.map((record) => record.owner))} onChange={setOwner} />
            <label>
              <span className="sr-only">Currency</span>
              <select value={selectedCurrency} onChange={(event) => setSelectedCurrency(event.target.value)}>
                {unique([currency, ...base.map(recordCurrency)]).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
          ☷ Advanced
        </button>
        <button type="button" onClick={reset}>
          Clear filters
        </button>
      </div>
      {advanced && (
        <div className="analysis-advanced">
          <label>
            From date
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            To date
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
          <label>
            Minimum value
            <input type="number" min="0" value={minimum} onChange={(event) => setMinimum(event.target.value)} />
          </label>
          <label>
            Maximum value
            <input type="number" min="0" value={maximum} onChange={(event) => setMaximum(event.target.value)} />
          </label>
        </div>
      )}
      <div className="analysis-metrics">
        {metrics.map(([label, value, note]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <div className="analysis-chart-grid">
        <section className="analysis-card">
          <div className="analysis-card-heading">
            <div>
              <h2>{isLead ? "Lead generation & conversion" : "Monthly issued invoice value"}</h2>
              <p>{isLead ? "Leads by creation month" : `Recorded amount (${selectedCurrency})`}</p>
            </div>
            <div className="analysis-chart-toggle" aria-label="Chart display">
              <button type="button" aria-pressed={chart === "line"} onClick={() => setChart("line")}>
                Line
              </button>
              <button type="button" aria-pressed={chart === "bar"} onClick={() => setChart("bar")}>
                Bar
              </button>
            </div>
          </div>
          {chartRows.length ? (
            <TrendChart
              rows={chartRows}
              chart={chart}
              secondary={isLead}
              ariaLabel={isLead ? "Lead creation and current conversions by month" : "Issued invoice value by month"}
            />
          ) : (
            <p className="analysis-empty">No dated records match these filters.</p>
          )}
          <div className="analysis-legend">
            <span>
              <i />
              {isLead ? "New leads" : "Issued invoices"}
            </span>
            {isLead && (
              <span>
                <i className="is-green" />
                Currently converted
              </span>
            )}
          </div>
          <p className="analysis-caption">
            {isLead
              ? "Conversion reflects each lead’s current status, grouped by creation month."
              : "Only issued invoices with a recorded date are plotted."}{" "}
            Months without matching dated records are shown as zero.{" "}
            {chartRecords.length - dated.length > 0 &&
              `${chartRecords.length - dated.length} undated ${isLead ? "lead(s)" : "issued invoice(s)"} excluded from the chart.`}
          </p>
        </section>
        <section className="analysis-card">
          <div className="analysis-card-heading">
            <div>
              <h2>{isLead ? "Lead pipeline" : "Commercial document value"}</h2>
              <p>{isLead ? "Number of records by current stage" : `Recorded amounts (${selectedCurrency}), all statuses`}</p>
            </div>
          </div>
          <div className="analysis-breakdown">
            {breakdown.map((item) => (
              <div key={item.label}>
                <div>
                  <span>{item.label}</span>
                  <strong>{isLead ? item.value : money(item.money)}</strong>
                </div>
                <div className="analysis-track">
                  <span className={item.label === "Converted" ? "is-green" : ""} style={{ width: `${(item.value / maxBar) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      {isLead ? (
        <div className="analysis-chart-grid">
          <section className="analysis-card">
            <div className="analysis-card-heading">
              <div>
                <h2>Lead funnel</h2>
                <p>Historical cohort progression</p>
              </div>
            </div>
            <p className="analysis-empty">Stage history is not stored, so funnel progression cannot be calculated from live records.</p>
          </section>
          <section className="analysis-card">
            <div className="analysis-card-heading">
              <div>
                <h2>Lead sources</h2>
                <p>Acquisition channel distribution</p>
              </div>
            </div>
            {sources.length ? (
              <div className="analysis-source-layout">
                <div className="analysis-donut" style={{ background: `conic-gradient(${sourceGradient})` }}>
                  <div>
                    <strong>{filtered.length}</strong>
                    <span>Total leads</span>
                  </div>
                </div>
                <ul>
                  {sources.map((row, index) => (
                    <li key={row.label}>
                      <span>
                        <i style={{ background: sourceColors[index % sourceColors.length] }} />
                        {row.label}
                      </span>
                      <strong>{row.count}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="analysis-empty">No leads match these filters.</p>
            )}
          </section>
        </div>
      ) : (
        <section className="analysis-card analysis-table-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Product &amp; service performance</h2>
              <p>Issued invoice line items with a recorded name and amount</p>
            </div>
          </div>
          {products.length ? (
            <div className="analysis-breakdown">
              {products.slice(0, 8).map((item) => (
                <div key={item.name}>
                  <div>
                    <span>{item.name}</span>
                    <strong>
                      {money(item.amount)} · {item.documents} invoice{item.documents === 1 ? "" : "s"}
                    </strong>
                  </div>
                  <div className="analysis-track">
                    <span style={{ width: `${Number((item.amount * 100n) / (maxProduct === 0n ? 1n : maxProduct))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="analysis-empty">No issued invoices in this view have structured line items.</p>
          )}
        </section>
      )}
      {isLead && (
        <section className="analysis-card analysis-table-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Lead source performance</h2>
              <p>Current conversion by acquisition source</p>
            </div>
            <span>Summary view</span>
          </div>
          <div className="analysis-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Leads</th>
                  <th>Converted</th>
                  <th>Conversion</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td>{row.count}</td>
                    <td>{row.converted}</td>
                    <td>{(row.count ? (row.converted / row.count) * 100 : 0).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!sources.length && <p className="analysis-empty">No leads match these filters.</p>}
          </div>
        </section>
      )}
      <section className="analysis-card analysis-table-card">
        <div className="analysis-card-heading">
          <div>
            <h2>{isLead ? "Lead details" : "Commercial document details"}</h2>
            <p>{filtered.length} matching records</p>
          </div>
          <span>Open a record for details</span>
        </div>
        <div className="analysis-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Record</th>
                <th>{isLead ? "Source" : "Document type"}</th>
                <th>Status</th>
                <th>Owner</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((record) => (
                <tr key={`${record.kind}-${record.id}`}>
                  <th scope="row">
                    <button type="button" onClick={() => onOpen(record)}>
                      {record.name}
                      <small>{record.id}</small>
                    </button>
                  </th>
                  <td>{isLead ? record.leadDetails?.origin || "Unknown" : record.kind}</td>
                  <td>{record.status}</td>
                  <td>{record.owner}</td>
                  <td>{money(recordAmountMinor(record))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <p className="analysis-empty">No records match these filters. Clear filters to see more.</p>}
        </div>
      </section>
      <p className="analysis-caption">
        Live workspace records.{" "}
        {isLead
          ? "Stage history is unavailable, so a historical funnel cannot be calculated."
          : "Amounts are recorded document values; tax, credits and currency conversion are not calculated here. Records without a currency use the workspace currency. Date filters exclude undated records."}{" "}
        {truncated ? "This report shows the first 2,000 commercial documents. " : ""}
        {generatedAt ? `Updated ${new Date(generatedAt).toLocaleString()}.` : ""}
      </p>
    </div>
  );
}

function Filter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label}: All</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
