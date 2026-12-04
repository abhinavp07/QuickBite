// Temporary body for pages that are not built yet: what the page is for and
// which API endpoints it will use. Replace page by page.
export default function PagePlaceholder({ title, children, endpoints = [] }) {
  return (
    <section>
      <h1>{title}</h1>
      <div className="card placeholder">
        <p>{children}</p>
        {endpoints.length > 0 && (
          <>
            <p className="muted">Data will come from:</p>
            <ul className="endpoint-list">
              {endpoints.map((e) => <li key={e}><code>{e}</code></li>)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
