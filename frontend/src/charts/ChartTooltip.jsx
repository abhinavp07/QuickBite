// Tooltip body for Recharts' <Tooltip content={...}>. The value leads
// (strong), its label follows (secondary). Text goes in as React text, never
// as HTML.
//   heading: e.g. the date or item name
//   rows:    [{ value, label }]
export default function ChartTooltip({ heading, rows }) {
  return (
    <div className="chart-tooltip">
      {heading && <div className="chart-tooltip-heading">{heading}</div>}
      {rows.map((r) => (
        <div key={r.label} className="chart-tooltip-row">
          <strong>{r.value}</strong> <span>{r.label}</span>
        </div>
      ))}
    </div>
  );
}
