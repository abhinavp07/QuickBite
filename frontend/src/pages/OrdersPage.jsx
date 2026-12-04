import { Link, useSearchParams } from 'react-router';
import { useActingAs } from '../context/ActingAsContext.jsx';
import { useApi } from '../hooks/useApi.js';
import Status from '../components/Status.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Pagination from '../components/Pagination.jsx';
import { ORDER_STATUSES, statusLabel } from '../orderStatus.js';
import { formatDateTime, formatMoney, plural } from '../format.js';

const PAGE_SIZE = 20;

// "/orders" — the acting customer's order history, newest first
// (3+ table op #1), filtered by status (User query #2):
// GET /api/customers/:id/orders?status=&limit=&offset=
// Status and page are kept in the URL (?status=&page=).
export default function OrdersPage() {
  const { user } = useActingAs();
  const [params, setParams] = useSearchParams();
  const status = ORDER_STATUSES.some((s) => s.value === params.get('status')) ? params.get('status') : '';
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);

  const history = useApi(`/customers/${user.id}/orders`, {
    status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  });
  const data = history.data;
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;

  const setFilter = (value) => setParams(value ? { status: value } : {}, { replace: true });
  const goTo = (p) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (p > 1) next.set('page', p); else next.delete('page');
      return next;
    });
    window.scrollTo({ top: 0 });
  };

  return (
    <section>
      <h1>My orders</h1>

      <div className="status-filter" role="group" aria-label="Filter by status">
        {[{ value: '', label: 'All' }, ...ORDER_STATUSES].map((s) => (
          <button
            key={s.value || 'all'}
            type="button"
            className={status === s.value ? 'chip selected' : 'chip'}
            aria-pressed={status === s.value}
            onClick={() => setFilter(s.value)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <p className="muted results-count" aria-live="polite">
        {data && `${plural(data.total, status ? `${statusLabel(status).toLowerCase()} order` : 'order')}`}
      </p>

      <Status loading={history.loading && !data} error={history.error} onRetry={history.reload} />

      {data && data.total === 0 && (
        <div className="notice">
          {status
            ? <p>No {statusLabel(status).toLowerCase()} orders. <button type="button" className="link-button" onClick={() => setFilter('')}>Show all orders</button></p>
            : <><p>You haven&apos;t ordered anything yet.</p><Link to="/" className="button">Browse restaurants</Link></>}
        </div>
      )}
      {data && data.total > 0 && data.orders.length === 0 && (
        <p className="muted">
          No orders on page {page}. <button type="button" className="link-button" onClick={() => goTo(1)}>Go to page 1</button>
        </p>
      )}

      {data && data.orders.length > 0 && (
        <ul className={`order-list${history.loading ? ' stale' : ''}`}>
          {data.orders.map((o) => <OrderRow key={o.orderId} order={o} />)}
        </ul>
      )}

      {data && <Pagination page={page} totalPages={totalPages} onChange={goTo} disabled={history.loading} />}
    </section>
  );
}

function OrderRow({ order }) {
  const summary = order.items.map((i) => `${i.quantity} × ${i.name}`).join(', ');
  return (
    <li className="order-row card">
      <div className="order-row-main">
        <div className="order-row-title">
          <Link to={`/orders/${order.orderId}`}>{order.restaurant.name}</Link>
          <StatusBadge status={order.status} />
        </div>
        <div className="muted small">Order #{order.orderId} · {formatDateTime(order.placedAt)}</div>
        <div className="order-row-items small" title={summary}>{summary}</div>
      </div>
      <div className="order-row-side">
        <strong>{formatMoney(order.total)}</strong>
        {order.reviewed === false && <Link to={`/orders/${order.orderId}#review`} className="button small-button">Leave a review</Link>}
        {order.reviewed === true && <span className="muted small">✓ Reviewed</span>}
        <Link to={`/orders/${order.orderId}`} className="small">View details</Link>
      </div>
    </li>
  );
}
