"use client";

import { useState, type ReactNode } from "react";
import "./analysis-report.css";

// The example is denominated in whole INR, so additions use exact integer amounts.
const customers = [
  { name: "Northstar Medical", invoiced: 800000, collected: 500000, outstanding: 300000 },
  { name: "Meridian Systems", invoiced: 600000, collected: 400000, outstanding: 200000 },
  { name: "Cedar Valley", invoiced: 400000, collected: 250000, outstanding: 150000 },
  { name: "Other customers", invoiced: 3000000, collected: 2450000, outstanding: 550000 },
];
const collections = [4, 5, 6, 6, 7, 8];
const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const aging = [
  { label: "Not yet due", amount: 660000 },
  { label: "1–30 days", amount: 280000 },
  { label: "31–60 days", amount: 140000 },
  { label: "61–90 days", amount: 80000 },
  { label: "90+ days", amount: 40000 },
];
const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

export function PaymentReport({ workspaceReport }: { workspaceReport: ReactNode }) {
  const [view, setView] = useState<"sample" | "workspace">("sample");
  const [customer, setCustomer] = useState("");
  const [chart, setChart] = useState<"line" | "bar">("line");
  const rows = customer ? customers.filter((item) => item.name === customer) : customers;
  const total = (key: "invoiced" | "collected" | "outstanding") => rows.reduce((sum, item) => sum + item[key], 0);
  const invoiced = total("invoiced");
  const collected = total("collected");
  const outstanding = total("outstanding");
  const cards = [
    { label: "Invoiced amount", value: money(invoiced), note: "Sample invoice value" },
    { label: "Collected", value: money(collected), note: "Sample collections" },
    { label: "Outstanding", value: money(outstanding), note: "Unsettled balance" },
    { label: "Overdue", value: customer ? "Unavailable" : money(540000), note: customer ? "Customer aging not supplied" : "Past due date" },
    { label: "Collection rate", value: `${invoiced ? Math.round(collected * 1000 / invoiced) / 10 : 0}%`, note: "Collected ÷ invoiced" },
  ];
  const exportSample = () => {
    const lines = [["Customer", "Invoice value (INR)", "Collected (INR)", "Outstanding (INR)"], ...rows.map((row) => [row.name, row.invoiced, row.collected, row.outstanding])];
    const csv = lines.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "payment-report-sample.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
  return <div className="payment-report">
    <div className="payment-view-switch" role="group" aria-label="Payment report data">
      <button type="button" aria-pressed={view === "sample"} onClick={() => setView("sample")}>Sample report</button>
      <button type="button" aria-pressed={view === "workspace"} onClick={() => setView("workspace")}>Workspace payments</button>
    </div>
    {view === "workspace" ? workspaceReport : <div className="analysis-report">
      <header className="analysis-heading"><div><p className="analysis-eyebrow">Reports &amp; Analytics / Payments</p><h1>Payment Report</h1><p>Monitor collections, outstanding amounts and overdue balances.</p></div><button type="button" className="analysis-export" onClick={exportSample}>↓ Export sample CSV</button></header>
      <p className="payment-sample-note">Sample report using the supplied example. These figures are separate from workspace payment records.</p>
      <div className="analysis-filters" aria-label="Sample report filters"><label><span className="sr-only">Customer</span><select value={customer} onChange={(event) => setCustomer(event.target.value)}><option value="">All customers</option>{customers.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label><button type="button" onClick={() => setCustomer("")}>Clear filters</button><span className="payment-currency">Currency: INR</span></div>
      <div className="analysis-metrics">{cards.map((card) => <article key={card.label}><span>{card.label}</span><strong className={card.label === "Overdue" && !customer ? "payment-overdue" : ""}>{card.value}</strong><small>{card.note}</small></article>)}</div>
      <div className="analysis-chart-grid">
        <section className="analysis-card"><div className="analysis-card-heading"><div><h2>Monthly collections</h2><p>Illustrative monthly totals · ₹ lakh</p></div><div className="analysis-chart-toggle" aria-label="Chart display"><button type="button" aria-pressed={chart === "line"} onClick={() => setChart("line")}>Line</button><button type="button" aria-pressed={chart === "bar"} onClick={() => setChart("bar")}>Bar</button></div></div>
          {customer ? <p className="analysis-empty">Monthly collections are available only for the complete sample.</p> : <><CollectionChart chart={chart} /><div className="analysis-legend"><span><i />Payments received</span></div></>}
        </section>
        <section className="analysis-card"><div className="analysis-card-heading"><div><h2>Outstanding aging</h2><p>Illustrative totals · INR</p></div></div>{customer ? <p className="analysis-empty">Aging by customer was not supplied for this sample.</p> : <div className="analysis-breakdown">{aging.map((item, index) => <div key={item.label}><div><span>{item.label}</span><strong>{money(item.amount)}</strong></div><div className="analysis-track"><span className={index ? "payment-aging-overdue" : ""} style={{ width: `${item.amount / 660000 * 100}%` }} /></div></div>)}</div>}</section>
      </div>
      <section className="analysis-card analysis-table-card"><div className="analysis-card-heading"><div><h2>Outstanding by customer</h2><p>Supplied sample figures</p></div><span>Summary view</span></div><div className="analysis-table-wrap"><table><thead><tr><th>Customer</th><th>Invoice value</th><th>Collected</th><th>Outstanding</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name}><th scope="row">{row.name}</th><td>{money(row.invoiced)}</td><td>{money(row.collected)}</td><td>{money(row.outstanding)}</td></tr>)}</tbody></table></div></section>
    </div>}
  </div>;
}

function CollectionChart({ chart }: { chart: "line" | "bar" }) {
  const x = (index: number) => 65 + index * 58;
  const y = (value: number) => 150 - value * 12;
  const points = collections.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  return <svg className="analysis-chart" viewBox="0 0 400 190" role="img" aria-label="Illustrative monthly collections, July to December, in lakh rupees">
    {[0, 2, 4, 6, 8, 10].map((value) => <g key={value}><line x1="42" x2="380" y1={y(value)} y2={y(value)} className="analysis-gridline" /><text x="36" y={y(value) + 3} textAnchor="end">{value}</text></g>)}
    {chart === "line" ? <><polygon points={`${x(0)},150 ${points} ${x(5)},150`} className="analysis-area" /><polyline points={points} className="analysis-line" />{collections.map((value, index) => <circle key={months[index]} cx={x(index)} cy={y(value)} r="3" className="analysis-dot"><title>{`${months[index]}: ₹${value} lakh`}</title></circle>)}</> : collections.map((value, index) => <rect key={months[index]} x={x(index) - 8} y={y(value)} width="16" height={150 - y(value)} rx="1" className="analysis-bar-fill"><title>{`${months[index]}: ₹${value} lakh`}</title></rect>)}
    {months.map((month, index) => <text key={month} x={x(index)} y="170" textAnchor="middle">{month}</text>)}
  </svg>;
}
