"use client";

import { useState } from "react";

export type ChartRow = {
  label: string;
  value: number;
  second: number;
  display: string;
  secondDisplay?: string | undefined;
};

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en", { month: "short", year: "2-digit", timeZone: "UTC" });

export function TrendChart({
  rows,
  chart,
  secondary,
  ariaLabel,
}: {
  rows: ChartRow[];
  chart: "line" | "bar";
  secondary: boolean;
  ariaLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const maximum = Math.max(1, ...rows.map((row) => Math.max(row.value, row.second)));
  const roughStep = maximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep || 1));
  const normalized = roughStep / magnitude;
  const step = secondary && maximum <= 8
    ? Math.max(1, Math.ceil(roughStep))
    : (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
  const axisMaximum = Math.ceil(maximum / step) * step || 1;
  const tickCount = Math.round(axisMaximum / step);
  const x = (index: number) => 56 + (index + 0.5) * 316 / Math.max(rows.length, 1);
  const y = (value: number) => 150 - (value / axisMaximum) * 120;
  const points = (key: "value" | "second") => rows.map((row, index) => `${x(index)},${y(row[key])}`).join(" ");
  const barWidth = Math.min(22, 200 / Math.max(rows.length, 1));
  const labelEvery = Math.max(1, Math.ceil(rows.length / 8));
  const hovered = active === null ? null : rows[active];

  return (
    <div className="analysis-chart-wrap">
      <svg
        className="analysis-chart"
        viewBox="0 0 400 190"
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setActive(null)}
      >
        {Array.from({ length: tickCount + 1 }, (_, tick) => (
          <g key={tick}>
            <line x1="56" x2="372" y1={y(tick * step)} y2={y(tick * step)} className="analysis-gridline" />
            <text x="50" y={y(tick * step) + 3} textAnchor="end">
              {Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(tick * step)}
            </text>
          </g>
        ))}
        {chart === "line" ? (
          <>
            <polygon points={`${x(0)},150 ${points("value")} ${x(rows.length - 1)},150`} className="analysis-area" />
            <polyline points={points("value")} className="analysis-line" />
            {secondary && <polyline points={points("second")} className="analysis-line is-green" />}
            {rows.map((row, index) => (
              <g key={row.label}>
                <circle cx={x(index)} cy={y(row.value)} r={active === index ? 4.5 : 3} className="analysis-dot" />
                {secondary && <circle cx={x(index)} cy={y(row.second)} r="2.5" className="analysis-dot is-green" />}
              </g>
            ))}
          </>
        ) : (
          rows.map((row, index) => (
            <g key={row.label}>
              <rect
                x={x(index) - (secondary ? barWidth : barWidth / 2)}
                y={y(row.value)}
                width={barWidth}
                height={Math.max(0, 150 - y(row.value))}
                rx="2"
                className="analysis-bar-fill"
              />
              {secondary && (
                <rect
                  x={x(index) + 1}
                  y={y(row.second)}
                  width={barWidth}
                  height={Math.max(0, 150 - y(row.second))}
                  rx="2"
                  className="analysis-bar-fill is-green"
                />
              )}
            </g>
          ))
        )}
        {rows.map((row, index) => (
          <rect
            key={`${row.label}-hit`}
            x={x(index) - 316 / Math.max(rows.length, 1) / 2}
            y="24"
            width={316 / Math.max(rows.length, 1)}
            height="130"
            className="analysis-chart-hit"
            onMouseEnter={() => setActive(index)}
          />
        ))}
        {active !== null && <line x1={x(active)} x2={x(active)} y1="30" y2="150" className="analysis-chart-guide" />}
        {rows.map((row, index) =>
          index % labelEvery === 0 || index === rows.length - 1 ? (
            <text key={row.label} x={x(index)} y="170" textAnchor="middle">
              {monthLabel(row.label)}
            </text>
          ) : null,
        )}
      </svg>
      {hovered && (
        <p className="analysis-chart-tooltip" role="status">
          <strong>{monthLabel(hovered.label)}</strong>
          <span>{hovered.display}</span>
          {secondary && hovered.secondDisplay ? <span>{hovered.secondDisplay}</span> : null}
        </p>
      )}
    </div>
  );
}
