"use client";

import { useState } from "react";
import type { ApiTaxInvoice } from "../e-invoices/e-invoice-api";
import { amountMinor, formatMinorMoney, recordAmountMinor, sumMinor, type ReportRecord } from "../reports/reports-money";
import { useGeographicDirectory } from "./useGeographicDirectory";
import "./analysis-report.css";

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (code: string) => (/^[A-Z]{2}$/.test(code) ? countryNames.of(code) ?? code : code || "Unknown");
const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
const addressParts = (record: ReportRecord) =>
  (record.leadDetails?.address ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
const isOpen = (record: ReportRecord) => !["Converted", "Lost", "Closed", "Archived", "Deleted"].includes(record.status);

export function GeographicReport({
  records,
  invoices,
  currency,
  generatedAt,
  salesAvailable,
  onExport,
  onOpen,
}: {
  records: ReportRecord[];
  invoices: ApiTaxInvoice[];
  currency: string;
  generatedAt?: string;
  salesAvailable: boolean;
  onExport: (records: ReportRecord[]) => void;
  onOpen: (record: ReportRecord) => void;
}) {
  const [country, setCountry] = useState("");
  const [state, setState] = useState<{ id: string; name: string } | null>(null);
  const [district, setDistrict] = useState<{ id: string; name: string } | null>(null);
  const [area, setArea] = useState("");
  const [period, setPeriod] = useState("all");
  const [product, setProduct] = useState("");
  const [owner, setOwner] = useState("");
  const [stage, setStage] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [groupBy, setGroupBy] = useState<"address" | "country">("country");
  const directory = useGeographicDirectory(country, state?.id ?? "");
  const leads = records.filter((record) => record.kind === "Lead");
  const selectedCountryLeads = leads.filter((record) => !country || record.leadDetails?.countryIso?.toUpperCase() === country);
  const suggestions = unique(
    selectedCountryLeads
      .filter((record) => {
        const address = (record.leadDetails?.address ?? "").toLocaleLowerCase();
        return [state?.name, district?.name].every((term) => !term || address.includes(term.toLocaleLowerCase()));
      })
      .flatMap(addressParts),
  );
  const filtered = selectedCountryLeads.filter((record) => {
    const address = (record.leadDetails?.address ?? "").toLocaleLowerCase();
    const created = record.leadDetails?.createdAt?.slice(0, 10);
    let inPeriod = true;
    if (period !== "all") {
      const cutoff = new Date();
      const today = cutoff.toISOString().slice(0, 10);
      cutoff.setMonth(cutoff.getMonth() - Number(period));
      inPeriod = Boolean(created && created >= cutoff.toISOString().slice(0, 10) && created <= today);
    }
    return (
      [state?.name ?? "", district?.name ?? "", area].every(
        (term) => !term.trim() || address.includes(term.trim().toLocaleLowerCase()),
      ) &&
      inPeriod &&
      (!product || record.leadDetails?.requestFor === product) &&
      (!owner || record.owner === owner) &&
      (!stage || record.status === stage)
    );
  });
  const location = (record: ReportRecord) =>
    groupBy === "country"
      ? countryName(record.leadDetails?.countryIso?.toUpperCase() ?? "")
      : record.leadDetails?.address?.trim() || "Address not recorded";
  const issuedInvoices = invoices.filter((invoice) => invoice.status === "Issued");
  const invoiceValueFor = (items: ReportRecord[]) => {
    const codes = new Set(items.map((record) => record.id));
    return issuedInvoices
      .filter((invoice) => codes.has(invoice.leadCode))
      .reduce((total, invoice) => total + amountMinor(invoice.total), 0n);
  };
  const groups = unique(filtered.map(location))
    .map((label) => {
      const items = filtered.filter((record) => location(record) === label);
      return {
        label,
        records: items,
        converted: items.filter((record) => record.status === "Converted").length,
        pipeline: sumMinor(items.filter(isOpen)),
        invoiced: invoiceValueFor(items),
      };
    })
    .sort((a, b) => b.records.length - a.records.length || a.label.localeCompare(b.label));
  const openLeads = filtered.filter(isOpen);
  const money = (amount: bigint) => formatMinorMoney(amount, currency);
  const maxCount = Math.max(1, ...groups.map((item) => item.records.length));
  const maxPipeline = groups.reduce((max, item) => (item.pipeline > max ? item.pipeline : max), 1n);
  const countries = unique([
    ...directory.countries.map((item) => item.id),
    "IN",
    ...leads.map((record) => record.leadDetails?.countryIso?.toUpperCase() ?? ""),
  ]).sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const reset = () => {
    setCountry("");
    setState(null);
    setDistrict(null);
    setArea("");
    setPeriod("all");
    setProduct("");
    setOwner("");
    setStage("");
  };
  const invoiced = invoiceValueFor(filtered);
  const metrics = [
    { label: "Locations", value: String(groups.length), note: groupBy === "address" ? "Distinct entered addresses" : "Countries represented" },
    { label: "Total leads", value: String(filtered.length), note: "Matching live leads" },
    { label: "Converted leads", value: String(filtered.filter((record) => record.status === "Converted").length), note: "Current lead status" },
    { label: "Pipeline value", value: money(sumMinor(openLeads)), note: "Open lead estimates" },
    { label: "Top location", value: groups[0]?.label ?? "—", note: "By number of leads" },
  ];

  return (
    <div className="geographic-report">
      <div className="analysis-report">
        <header className="analysis-heading">
          <div>
            <p className="analysis-eyebrow">Reports &amp; Analytics / Geographic</p>
            <h1>Geographic Report</h1>
            <p>Explore live lead activity across countries and entered addresses.</p>
          </div>
          <button type="button" className="analysis-export geographic-export" onClick={() => onExport(filtered)} aria-label="Export matching leads as CSV">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v11m-4-4 4 4 4-4" />
              <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
            </svg>
            <span>Export leads</span>
          </button>
        </header>
        <div className="analysis-filters" aria-label="Geographic report filters">
          <label>
            <span className="sr-only">Creation period</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="all">All time</option>
              <option value="3">Last 3 months</option>
              <option value="6">Last 6 months</option>
              <option value="12">Last 12 months</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Country</span>
            <select
              value={country}
              onChange={(event) => {
                setCountry(event.target.value);
                setState(null);
                setDistrict(null);
                setArea("");
              }}
            >
              <option value="">{directory.countriesLoading ? "Loading countries…" : "All countries"}</option>
              {countries.map((code) => (
                <option key={code} value={code}>
                  {countryName(code)} ({code})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">State or region</span>
            <select
              value={state?.id ?? ""}
              disabled={!country || directory.statesLoading || !directory.states.length}
              onChange={(event) => {
                setState(directory.states.find((item) => item.id === event.target.value) ?? null);
                setDistrict(null);
                setArea("");
              }}
            >
              <option value="">
                {!country ? "Select country first" : directory.statesLoading ? "Loading regions…" : directory.states.length ? "All states / regions" : "No regions available"}
              </option>
              {directory.states.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">District or equivalent</span>
            <select
              value={district?.id ?? ""}
              disabled={!state || directory.districtsLoading || !directory.districts.length}
              onChange={(event) => {
                setDistrict(directory.districts.find((item) => item.id === event.target.value) ?? null);
                setArea("");
              }}
            >
              <option value="">
                {!state ? "Select region first" : directory.districtsLoading ? "Loading districts…" : directory.districts.length ? "All districts / areas" : "No districts available"}
              </option>
              {directory.districts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Area address search</span>
            <input list="geography-area-parts" placeholder="Area" value={area} onChange={(event) => setArea(event.target.value)} />
          </label>
          <datalist id="geography-area-parts">
            {suggestions.map((part) => (
              <option key={part} value={part} />
            ))}
          </datalist>
          <label>
            <span className="sr-only">Product requested</span>
            <select value={product} onChange={(event) => setProduct(event.target.value)}>
              <option value="">All products</option>
              {unique(leads.map((record) => record.leadDetails?.requestFor ?? "")).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            ☷ Advanced
          </button>
          <button type="button" onClick={reset}>
            Clear filters
          </button>
        </div>
        <p className="analysis-caption geographic-explanation">
          Country, state and district lists use public administrative directories. Lead matching and area suggestions use text in the recorded address, so spelling and missing address details can affect results.{" "}
          <a href="https://lgdirectory.gov.in/" target="_blank" rel="noreferrer">
            India LGD
          </a>{" "}
          via{" "}
          <a href="https://india-lgd-index-api.vercel.app/about" target="_blank" rel="noreferrer">
            India LGD Index
          </a>{" "}
          (GODL-India); other countries:{" "}
          <a href="https://openadmindata.org/" target="_blank" rel="noreferrer">
            Open Admin Data
          </a>{" "}
          (CC BY 4.0).
        </p>
        <div className="analysis-caption" role="status" aria-live="polite">
          {directory.error ? (
            <>
              {directory.error}{" "}
              <button type="button" onClick={directory.retry}>
                Retry
              </button>
            </>
          ) : directory.statesLoading || directory.districtsLoading ? (
            "Loading locations…"
          ) : null}
        </div>
        {advanced && (
          <div className="analysis-advanced">
            <label>
              Lead owner
              <select value={owner} onChange={(event) => setOwner(event.target.value)}>
                <option value="">All owners</option>
                {unique(leads.map((record) => record.owner)).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Lead stage
              <select value={stage} onChange={(event) => setStage(event.target.value)}>
                <option value="">All stages</option>
                {unique(leads.map((record) => record.status)).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="analysis-metrics">
          {metrics.map((item) => (
            <article key={item.label}>
              <span>{item.label}</span>
              <strong className={item.label === "Top location" ? "geographic-top-location" : ""} title={item.value}>
                {item.value}
              </strong>
              <small>{item.note}</small>
            </article>
          ))}
        </div>
        <div className="geographic-breakdown-control">
          <label>
            Break down by{" "}
            <select value={groupBy} onChange={(event) => setGroupBy(event.target.value as "address" | "country")}>
              <option value="address">Entered address</option>
              <option value="country">Country</option>
            </select>
          </label>
        </div>
        <div className="analysis-chart-grid">
          <section className="analysis-card">
            <div className="analysis-card-heading">
              <div>
                <h2>Pipeline by location</h2>
                <p>Open lead estimates · {currency}</p>
              </div>
            </div>
            {groups.length ? (
              <div className="analysis-breakdown">
                {groups.slice(0, 8).map((item) => (
                  <div key={item.label}>
                    <div>
                      <span>{item.label}</span>
                      <strong>{money(item.pipeline)}</strong>
                    </div>
                    <div className="analysis-track">
                      <span style={{ width: `${Number((item.pipeline * 100n) / maxPipeline)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="analysis-empty">No leads match these location filters.</p>
            )}
            {groups.length > 8 && <p className="analysis-caption">Showing the first 8 locations by lead count. The full list is below.</p>}
          </section>
          <section className="analysis-card">
            <div className="analysis-card-heading">
              <div>
                <h2>Lead distribution by location</h2>
                <p>Number of matching records</p>
              </div>
            </div>
            {groups.length ? (
              <div className="analysis-breakdown">
                {groups.slice(0, 8).map((item) => (
                  <div key={item.label}>
                    <div>
                      <span>{item.label}</span>
                      <strong>{item.records.length}</strong>
                    </div>
                    <div className="analysis-track">
                      <span style={{ width: `${(item.records.length / maxCount) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="analysis-empty">No leads match these location filters.</p>
            )}
          </section>
        </div>
        <section className="analysis-card analysis-table-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Geographic performance</h2>
              <p>Current live leads by {groupBy === "country" ? "country" : "entered address"}</p>
            </div>
            <span>Summary view</span>
          </div>
          <div className="analysis-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Location</th>
                  <th>Leads</th>
                  <th>Converted</th>
                  <th>Open pipeline</th>
                  <th>Issued invoices</th>
                  <th>Lead share</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((item) => (
                  <tr key={item.label}>
                    <th scope="row">{item.label}</th>
                    <td>{item.records.length}</td>
                    <td>{item.converted}</td>
                    <td>{money(item.pipeline)}</td>
                    <td>{salesAvailable ? money(item.invoiced) : "—"}</td>
                    <td>{filtered.length ? ((item.records.length / filtered.length) * 100).toFixed(1) : "0.0"}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!groups.length && <p className="analysis-empty">No leads match these filters. Clear filters to see more.</p>}
          </div>
        </section>
        <section className="analysis-card analysis-table-card">
          <div className="analysis-card-heading">
            <div>
              <h2>Matching leads</h2>
              <p>{filtered.length} records</p>
            </div>
            <span>Open a record for details</span>
          </div>
          <div className="analysis-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Country</th>
                  <th>Entered address</th>
                  <th>Stage</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => (
                  <tr key={record.id}>
                    <th scope="row">
                      <button type="button" onClick={() => onOpen(record)}>
                        {record.name}
                        <small>{record.id}</small>
                      </button>
                    </th>
                    <td>{countryName(record.leadDetails?.countryIso?.toUpperCase() ?? "")}</td>
                    <td>{record.leadDetails?.address || "Not recorded"}</td>
                    <td>{record.status}</td>
                    <td>{money(recordAmountMinor(record))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <p className="analysis-caption">
          Live lead records. Issued invoice totals are linked through the invoice lead and the lead’s recorded country or address.
          {salesAvailable ? ` Matching issued invoices total ${money(invoiced)}.` : " Invoice totals are unavailable because sales documents are not granted."}{" "}
          Date filters exclude leads without a creation date.
          {generatedAt ? ` Updated ${new Date(generatedAt).toLocaleString()}.` : ""}
        </p>
      </div>
    </div>
  );
}
