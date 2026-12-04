// Loading / error / empty states, so every page shows them the same way.
export default function Status({ loading, error, empty, onRetry }) {
  if (loading) return <p className="status muted">Loading…</p>;
  if (error) {
    return (
      <div className="status error-box" role="alert">
        <p>{error.message}</p>
        {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
      </div>
    );
  }
  if (empty) return <p className="status muted">{empty}</p>;
  return null;
}
