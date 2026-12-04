import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useActingAs } from '../context/ActingAsContext.jsx';
import Status from '../components/Status.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Pagination from '../components/Pagination.jsx';
import { ACTION_LABELS, ORDER_STATUSES, statusLabel } from '../orderStatus.js';
import { formatAgo, formatDateTime, formatMoney } from '../format.js';

const PAGE_SIZE = 25;
const REFRESH_MS = 30_000;

// Filter tabs. "Active" is the work queue (oldest first); the others are
// history (newest first).
const ACTIVE = ['placed', 'preparing', 'out_for_delivery'];
const TABS = [
  { key: 'active', label: 'Active', statuses: ACTIVE, sort: 'oldest' },
  ...ORDER_STATUSES.map((s) => ({ key: s.value, label: s.label, statuses: [s.value], sort: s.value === 'delivered' || s.value === 'cancelled' ? 'newest' : 'oldest' })),
  { key: 'all', label: 'All', statuses: null, sort: 'newest' },
];

// "/manage/orders" — the manager's incoming orders:
//   GET   /api/restaurants/:id/orders?status=&sort=&limit=&offset=  (User query #2)
//   PATCH /api/orders/:id/status   advance or cancel (CUD #2, + MongoDB event)
//   PATCH /api/orders/:id/driver   assign a driver (GET /api/drivers for the list)
// The buttons come from each order's nextStatuses, so only moves the API
// allows are offered. Refreshes every 30 seconds to pick up new orders.
export default function ManageOrdersPage() {
  const { user } = useActingAs();
  return <IncomingOrders key={user.restaurantId} restaurantId={user.restaurantId} restaurantName={user.restaurantName} />;
}

function IncomingOrders({ restaurantId, restaurantName }) {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0];
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);

  const orders = useApi(`/restaurants/${restaurantId}/orders`, {
    status: tab.statuses?.join(','), sort: tab.sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  });
  const drivers = useApi('/drivers');
  const [busy, setBusy] = useState(null); // orderId with a request in flight
  const [rowError, setRowError] = useState(null); // { orderId, message }
  const [cancelling, setCancelling] = useState(null); // orderId with the cancel form open
  const [flash, setFlash] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const { reload } = orders;
  useEffect(() => {
    const timer = setInterval(() => { reload(); setNow(Date.now()); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const data = orders.data;
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;
  const counts = data?.statusCounts;
  const countFor = (t) => (counts ? (t.statuses ?? ORDER_STATUSES.map((s) => s.value)).reduce((n, s) => n + counts[s], 0) : null);

  const selectTab = (key) => { setParams(key === 'active' ? {} : { tab: key }, { replace: true }); setCancelling(null); };
  const goTo = (p) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (p > 1) next.set('page', p); else next.delete('page');
      return next;
    });
  };

  // Runs one change to an order, then refreshes the list. On a 409 (someone
  // else changed the order first) the list refreshes too, to show why.
  const change = async (orderId, request, message) => {
    setBusy(orderId);
    setRowError(null);
    try {
      const result = await request();
      setFlash({ text: message, warning: result.trackingEventLogged === false });
      setCancelling(null);
      reload();
    } catch (err) {
      setRowError({ orderId, message: err.message });
      if (err.status === 409 || err.status === 404) reload();
    } finally {
      setBusy(null);
    }
  };

  const advance = (order, status) => change(
    order.orderId,
    () => api.patch(`/orders/${order.orderId}/status`, { status }),
    `Order #${order.orderId} is now ${statusLabel(status).toLowerCase()}.`,
  );
  const cancel = (order, reason) => change(
    order.orderId,
    () => api.patch(`/orders/${order.orderId}/status`, { status: 'cancelled', reason: reason || undefined }),
    `Order #${order.orderId} was cancelled.`,
  );
  const assign = (order, driverId) => {
    const driver = drivers.data?.find((d) => d.driverId === driverId);
    return change(
      order.orderId,
      () => api.patch(`/orders/${order.orderId}/driver`, { driverId }),
      `${driver?.name ?? `Driver #${driverId}`} is assigned to order #${order.orderId}.`,
    );
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Incoming orders — {restaurantName}</h1>
          <p className="muted small">
            Updates every {REFRESH_MS / 1000} seconds.{' '}
            <button type="button" className="link-button" onClick={() => { reload(); setNow(Date.now()); }}>Refresh now</button>
          </p>
        </div>
      </div>

      <div className="status-filter" role="group" aria-label="Filter by status">
        {TABS.map((t) => {
          const n = countFor(t);
          return (
            <button
              key={t.key}
              type="button"
              className={tab.key === t.key ? 'chip selected' : 'chip'}
              aria-pressed={tab.key === t.key}
              onClick={() => selectTab(t.key)}
            >
              {t.label}{n !== null && <span className="chip-count">{n.toLocaleString('en-US')}</span>}
            </button>
          );
        })}
      </div>

      {flash && (
        <div className={`notice-inline flash ${flash.warning ? 'warning' : 'ok'}`} role="status">
          <span>
            {flash.text}
            {flash.warning && ' The tracking timeline could not be updated (MongoDB unavailable).'}
          </span>
          <button type="button" className="link-button" onClick={() => setFlash(null)}>Dismiss</button>
        </div>
      )}
      {drivers.error && <p className="error-text small">Couldn&apos;t load drivers: {drivers.error.message}</p>}
      <Status loading={orders.loading && !data} error={orders.error} onRetry={reload} />

      {data && data.orders.length === 0 && (
        <div className="notice">
          {data.total > 0
            ? <p>No orders on page {page}. <button type="button" className="link-button" onClick={() => goTo(1)}>Go to page 1</button></p>
            : <p>{tab.key === 'active' ? 'No active orders right now. New orders show up here automatically.' : `No ${tab.label.toLowerCase()} orders.`}</p>}
        </div>
      )}

      {data && data.orders.length > 0 && (
        <div className="table-wrap card flush">
          <table className={`data-table orders-table${orders.loading ? ' stale' : ''}`}>
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Customer</th>
                <th scope="col">Items</th>
                <th scope="col" className="num">Total</th>
                <th scope="col">Status</th>
                <th scope="col">Driver</th>
                <th scope="col" className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.map((o) => (
                <OrderRow
                  key={o.orderId}
                  order={o}
                  now={now}
                  drivers={drivers.data}
                  busy={busy === o.orderId}
                  error={rowError?.orderId === o.orderId ? rowError.message : null}
                  cancelling={cancelling === o.orderId}
                  onAdvance={(status) => advance(o, status)}
                  onAssign={(driverId) => assign(o, driverId)}
                  onAskCancel={() => { setCancelling(o.orderId); setRowError(null); }}
                  onCancel={(reason) => cancel(o, reason)}
                  onKeep={() => setCancelling(null)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && <Pagination page={page} totalPages={totalPages} onChange={goTo} disabled={orders.loading} />}
    </section>
  );
}

function OrderRow({ order, now, drivers, busy, error, cancelling, onAdvance, onAssign, onAskCancel, onCancel, onKeep }) {
  const [reason, setReason] = useState('');
  const advanceTo = order.nextStatuses.filter((s) => s !== 'cancelled');
  const canCancel = order.nextStatuses.includes('cancelled');
  const needsDriver = (status) => status === 'out_for_delivery' && !order.driver;
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);

  // The assigned driver stays in the list even if they've since gone inactive.
  const options = drivers ?? [];
  const driverOptions = order.driver && !options.some((d) => d.driverId === order.driver.driverId)
    ? [order.driver, ...options] : options;

  return (
    <>
      <tr className={busy ? 'busy-row' : undefined}>
        <td>
          <Link to={`/orders/${order.orderId}`} className="strong-link">#{order.orderId}</Link>
          <div className="muted small" title={formatDateTime(order.placedAt)}>{formatAgo(order.placedAt, now)}</div>
        </td>
        <td>
          {order.customer.name}
          <div className="muted small">{order.customer.address}</div>
        </td>
        <td>
          <ul className="compact-list">
            {order.items.map((i) => <li key={i.menuItemId}>{i.quantity} × {i.name}</li>)}
          </ul>
          {order.items.length > 1 && <div className="muted small">{itemCount} items</div>}
        </td>
        <td className="num">{formatMoney(order.total)}</td>
        <td><StatusBadge status={order.status} /></td>
        <td>
          {order.canAssignDriver ? (
            <select
              value={order.driver?.driverId ?? ''}
              onChange={(e) => onAssign(Number(e.target.value))}
              disabled={busy || !drivers}
              aria-label={`Driver for order #${order.orderId}`}
              className="driver-select"
            >
              {!order.driver && <option value="" disabled>Assign driver…</option>}
              {driverOptions.map((d) => (
                <option key={d.driverId} value={d.driverId}>{d.name} ({d.vehicleType})</option>
              ))}
            </select>
          ) : order.driver ? (
            <>{order.driver.name}<div className="muted small capitalize">{order.driver.vehicleType}</div></>
          ) : <span className="muted">—</span>}
        </td>
        <td className="actions-col">
          {cancelling ? (
            <form className="cancel-form" onSubmit={(e) => { e.preventDefault(); onCancel(reason.trim()); }}>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={200}
                placeholder="Reason (optional)"
                aria-label={`Reason for cancelling order #${order.orderId}`}
                autoFocus
              />
              <span className="row-actions">
                <button type="submit" className="danger" disabled={busy}>{busy ? 'Cancelling…' : 'Cancel order'}</button>
                <button type="button" className="secondary" onClick={onKeep} disabled={busy}>Keep</button>
              </span>
            </form>
          ) : (
            <span className="row-actions">
              {advanceTo.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onAdvance(s)}
                  disabled={busy || needsDriver(s)}
                  title={needsDriver(s) ? 'Assign a driver first' : undefined}
                >
                  {ACTION_LABELS[s]}
                </button>
              ))}
              {canCancel && (
                <button type="button" className="secondary danger-text" onClick={onAskCancel} disabled={busy}>Cancel…</button>
              )}
              {order.nextStatuses.length === 0 && <span className="muted small">—</span>}
            </span>
          )}
          {!cancelling && advanceTo.some(needsDriver) && <div className="muted small hint">Assign a driver to send it out.</div>}
        </td>
      </tr>
      {error && <tr className="error-row"><td colSpan={7} role="alert">{error}</td></tr>}
    </>
  );
}
