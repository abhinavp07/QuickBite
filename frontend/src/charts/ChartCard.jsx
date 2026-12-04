import { useId, useState } from 'react';

// A chart in a card with a Chart / Table switch, so every value can be read
// without hovering (the table is the accessible view of the same data).
//   chart, table: render functions; empty: message shown instead of both.
//   stale: data is reloading; the previous render stays, dimmed.
export default function ChartCard({ title, subtitle, chart, table, empty, stale, loading, error, onRetry, className = '' }) {
  const [view, setView] = useState('chart');
  const headingId = useId();

  let body;
  if (loading) body = <div className="chart-placeholder muted">Loading…</div>;
  else if (error) {
    body = (
      <div className="chart-placeholder">
        <div className="error-box" role="alert">
          <p>{error.message}</p>
          {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
        </div>
      </div>
    );
  } else if (empty) body = <div className="chart-placeholder muted">{empty}</div>;
  else body = <div className={stale ? 'stale' : undefined}>{view === 'chart' ? chart() : table()}</div>;

  const showToggle = !loading && !error && !empty;
  return (
    <section className={`card chart-card ${className}`} aria-labelledby={headingId}>
      <header className="chart-card-header">
        <div>
          <h2 id={headingId}>{title}</h2>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        {showToggle && (
          <div className="view-toggle" role="group" aria-label={`${title} view`}>
            <button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Chart</button>
            <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button>
          </div>
        )}
      </header>
      {body}
    </section>
  );
}
