// Previous / Next with "Page X of Y". Hidden when everything fits on one page.
export default function Pagination({ page, totalPages, onChange, disabled }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pages">
      <button type="button" className="secondary" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>
        ← Newer
      </button>
      <span className="muted">Page {page} of {totalPages}</span>
      <button type="button" className="secondary" disabled={disabled || page >= totalPages} onClick={() => onChange(page + 1)}>
        Older →
      </button>
    </nav>
  );
}
