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
