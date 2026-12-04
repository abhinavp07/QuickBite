// KPI tile: label, then the value (sans, semibold, proportional figures).
export default function StatTile({ label, value, note }) {
  return (
    <div className="stat-tile card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note && <div className="muted small">{note}</div>}
    </div>
  );
}
