"use client";

import { useState, type ReactNode } from "react";
import "./analysis-report.css";

const sampleCustomers = [
  { name: "Northstar Medical", orders: 12, sales: 800000, type: "Existing" },
  { name: "Meridian Systems", orders: 8, sales: 600000, type: "Existing" },
  { name: "Cedar Valley", orders: 6, sales: 400000, type: "Existing" },
  { name: "Sunrise Labs", orders: 1, sales: 350000, type: "New" },
];
const monthlyCustomers = [3, 4, 4, 5, 6, 8];
const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

export function CustomerReport({ workspaceReport }: { workspaceReport: ReactNode }) {
  const [view, setView] = useState<"sample" | "workspace">("sample");
  const [customerType, setCustomerType] = useState("");
  const [purchaseActivity, setPurchaseActivity] = useState("");
  const [chart, setChart] = useState<"line" | "bar">("line");
  const rows = sampleCustomers.filter((item) =>
    (!customerType || item.type === customerType) &&
    (!purchaseActivity || (purchaseActivity === "repeat" ? item.orders >= 2 : item.orders === 1)),
  );
  const exportSample = () => {
    const lines = [["Customer", "Orders", "Net sales (INR)", "Type"], ...rows.map((row) => [row.name, row.orders, row.sales, row.type])];
    const csv = lines.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "customer-report-sample.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
  const cards = [
    { label: "Buying customers", value: "82", note: "In the sample period" },
    { label: "New customers", value: "30", note: "First purchase" },
    { label: "Existing customers", value: "52", note: "Returning accounts" },
    { label: "Repeat buyers", value: "24", note: "2+ orders in period" },
    { label: "Repeat buyer rate", value: "29.3%", note: "Of buying customers" },
  ];

  return <div className="customer-report">
    <div className="payment-view-switch" role="group" aria-label="Customer report data">
      <button type="button" aria-pressed={view === "sample"} onClick={() => setView("sample")}>Sample report</button>
      <button type="button" aria-pressed={view === "workspace"} onClick={() => setView("workspace")}>Workspace customers</button>
    </div>
    {view === "workspace" ? workspaceReport : <div className="analysis-report">
      <header className="analysis-heading"><div><p className="analysis-eyebrow">Reports &amp; Analytics / Customer</p><h1>Customer Report</h1><p>Understand customer acquisition, repeat purchases and customer value.</p></div><button type="button" className="analysis-export" onClick={exportSample}>↓ Export sample CSV</button></header>
      <p className="payment-sample-note">Illustrative six-month sample from the supplied design. These figures are separate from workspace customer records.</p>
      <div className="analysis-metrics">{cards.map((card) => <article key={card.label}><span>{card.label}</span><strong>{card.value}</strong><small>{card.note}</small></article>)}</div>
      <div className="analysis-chart-grid">
        <section className="analysis-card"><div className="analysis-card-heading"><div><h2>New customer acquisition</h2><p>Number of records</p></div><div className="analysis-chart-toggle" aria-label="Chart display"><button type="button" aria-pressed={chart === "line"} onClick={() => setChart("line")}>Line</button><button type="button" aria-pressed={chart === "bar"} onClick={() => setChart("bar")}>Bar</button></div></div><AcquisitionChart chart={chart} /><div className="analysis-legend"><span><i />New customers</span></div></section>
        <section className="analysis-card"><div className="analysis-card-heading"><div><h2>Customer contribution</h2><p>Illustrative net sales · INR</p></div></div><div className="analysis-breakdown">{[{ label: "Existing customers", amount: 3400000 }, { label: "New customers", amount: 1400000 }].map((item) => <div key={item.label}><div><span>{item.label}</span><strong>{money(item.amount)}</strong></div><div className="analysis-track"><span style={{ width: `${item.amount / 3400000 * 100}%` }} /></div></div>)}</div></section>
      </div>
      <section className="analysis-card analysis-table-card"><div className="analysis-card-heading"><div><h2>Top customers by net sales</h2><p>Filters apply to the four listed customers; the cohort summary above remains unchanged.</p></div><span>Summary view</span></div>
        <div className="analysis-filters customer-table-filters" aria-label="Top customer filters"><label><span className="sr-only">Top customer type</span><select value={customerType} onChange={(event) => setCustomerType(event.target.value)}><option value="">All customer types</option><option value="New">New</option><option value="Existing">Existing</option></select></label><label><span className="sr-only">Top customer purchase activity</span><select value={purchaseActivity} onChange={(event) => setPurchaseActivity(event.target.value)}><option value="">All purchase activity</option><option value="repeat">Repeat buyers</option><option value="single">One order</option></select></label><button type="button" onClick={() => { setCustomerType(""); setPurchaseActivity(""); }}>Clear table filters</button></div>
        <div className="analysis-table-wrap"><table><thead><tr><th>Customer</th><th>Orders</th><th>Net sales</th><th>Type</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.orders}</td><td>{money(row.sales)}</td><td>{row.type}</td></tr>)}</tbody></table>{!rows.length && <p className="analysis-empty">No listed customers match these table filters.</p>}</div>
      </section>
      <p className="analysis-caption">The sample contains cohort totals and four top customers, not a complete customer or order dataset. Account owner, location and cohort-level filters require that underlying data.</p>
    </div>}
  </div>;
}

function AcquisitionChart({ chart }: { chart: "line" | "bar" }) {
  const x = (index: number) => 65 + index * 58;
  const y = (value: number) => 150 - value * 12;
  const points = monthlyCustomers.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  return <svg className="analysis-chart" viewBox="0 0 400 190" role="img" aria-label="Illustrative new customer acquisition, July to December">
    {[0, 2, 4, 6, 8, 10].map((value) => <g key={value}><line x1="42" x2="380" y1={y(value)} y2={y(value)} className="analysis-gridline" /><text x="36" y={y(value) + 3} textAnchor="end">{value}</text></g>)}
    {chart === "line" ? <><polygon points={`${x(0)},150 ${points} ${x(5)},150`} className="analysis-area" /><polyline points={points} className="analysis-line" />{monthlyCustomers.map((value, index) => <circle key={months[index]} cx={x(index)} cy={y(value)} r="3" className="analysis-dot"><title>{`${months[index]}: ${value} customers`}</title></circle>)}</> : monthlyCustomers.map((value, index) => <rect key={months[index]} x={x(index) - 8} y={y(value)} width="16" height={150 - y(value)} rx="1" className="analysis-bar-fill"><title>{`${months[index]}: ${value} customers`}</title></rect>)}
    {months.map((month, index) => <text key={month} x={x(index)} y="170" textAnchor="middle">{month}</text>)}
  </svg>;
}
