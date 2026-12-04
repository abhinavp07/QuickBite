import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useActingAs } from '../context/ActingAsContext.jsx';
import { useApi } from '../hooks/useApi.js';
import Status from '../components/Status.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import DeliveryTimeline from '../components/DeliveryTimeline.jsx';
import ReviewForm from '../components/ReviewForm.jsx';
import ReviewCard from '../components/ReviewCard.jsx';
import { isActiveStatus } from '../orderStatus.js';
import { formatDateTime, formatMoney } from '../format.js';

const REFRESH_MS = 30_000; // how often an active order's status and timeline refresh

// "/orders/:id" — one order: items and totals, restaurant and driver
// (3+ table op #1, GET /api/orders/:id), the delivery timeline
// (NoSQL access pattern 3, GET /api/orders/:id/tracking), and for delivered
// orders the review: shown if there is one (GET /api/orders/:id/review),
// otherwise the "Leave a review" form for the customer who ordered.
export default function OrderDetailPage() {
  const { id } = useParams();
  return <OrderView key={id} id={id} />;
}

// Who may look at an order here. Not security (there's no login), just
// keeps each role on its own orders.
function canView(user, order) {
  if (user.role === 'admin') return true;
  if (user.role === 'manager') return order.restaurant.restaurantId === user.restaurantId;
  return order.customerId === user.id;
}

function OrderView({ id }) {
  const { user } = useActingAs();
  const order = useApi(`/orders/${id}`);
  const tracking = useApi(`/orders/${id}/tracking`);
  const o = order.data;
  const allowed = o ? canView(user, o) : false;

  // Refresh while the order is still moving.
  const { reload: reloadOrder } = order;
  const { reload: reloadTracking } = tracking;
  const active = o ? isActiveStatus(o.status) : false;
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => { reloadOrder(); reloadTracking(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [active, reloadOrder, reloadTracking]);

  if (!o) {
    return (
      <section>
        <Status loading={order.loading} error={order.error} onRetry={order.error?.status === 404 ? undefined : order.reload} />
        {order.error && <p><BackLink role={user.role} /></p>}
      </section>
    );
  }

  if (!allowed) {
    return (
      <div className="notice">
        <h2>This order isn&apos;t yours to view</h2>
        <p>
          {user.role === 'manager'
            ? `Order #${o.orderId} is from ${o.restaurant.name}, not your restaurant.`
            : `Order #${o.orderId} belongs to another customer.`}
          {' '}Choose its owner in <strong>Acting as</strong> to see it.
        </p>
      </div>
    );
  }

  const deliveryMinutes = o.deliveredAt
    ? Math.round((new Date(o.deliveredAt) - new Date(o.placedAt)) / 60000) : null;

  return (
    <section>
      <p className="breadcrumb"><BackLink role={user.role} /></p>
      <header className="order-header">
        <h1>Order #{o.orderId}</h1>
        <StatusBadge status={o.status} />
      </header>
      <p className="muted order-dates">
        Placed {formatDateTime(o.placedAt)}
        {o.deliveredAt && <> · Delivered {formatDateTime(o.deliveredAt)} ({deliveryMinutes} min)</>}
      </p>

      <div className="order-layout">
        <div className="order-main">
          <div className="card">
            <h2>Items</h2>
            <table className="items-table">
              <thead>
                <tr><th scope="col">Item</th><th scope="col" className="num">Qty</th><th scope="col" className="num">Price</th><th scope="col" className="num">Total</th></tr>
              </thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.menuItemId}>
                    <td>{i.name}</td>
                    <td className="num">{i.quantity}</td>
                    <td className="num">{formatMoney(i.unitPrice)}</td>
                    <td className="num">{formatMoney(i.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="totals">
              <div><dt>Subtotal</dt><dd>{formatMoney(o.subtotal)}</dd></div>
              <div><dt>Delivery fee</dt><dd>{formatMoney(o.deliveryFee)}</dd></div>
              <div><dt>Tip</dt><dd>{formatMoney(o.tip)}</dd></div>
              <div className="totals-grand"><dt>Total</dt><dd>{formatMoney(o.total)}</dd></div>
            </dl>
          </div>

          <div className="order-parties">
            <div className="card">
              <h2>Restaurant</h2>
              <p><Link to={`/restaurants/${o.restaurant.restaurantId}`}>{o.restaurant.name}</Link></p>
              <p className="muted">{o.restaurant.cuisine}</p>
            </div>
            <div className="card">
              <h2>Driver</h2>
              {o.driver ? (
                <>
                  <p>{o.driver.name}</p>
                  <p className="muted">
                    <span className="capitalize">{o.driver.vehicleType}</span>
                    {o.driver.phone && <> · <a href={`tel:${o.driver.phone}`}>{o.driver.phone}</a></>}
                  </p>
                </>
              ) : (
                <p className="muted">{o.status === 'cancelled' ? 'No driver (cancelled).' : 'No driver assigned yet.'}</p>
              )}
            </div>
          </div>
        </div>

        <aside className="card tracking-card" aria-label="Delivery tracking">
          <h2>Tracking</h2>
          {active && <p className="muted small">Updates every {REFRESH_MS / 1000} seconds.</p>}
          <Status loading={tracking.loading && !tracking.data} error={tracking.error} onRetry={tracking.reload} />
          {tracking.data && <DeliveryTimeline events={tracking.data.events} order={o} />}
        </aside>
      </div>

      {o.status === 'delivered' && <ReviewSection order={o} user={user} />}
      {o.status !== 'delivered' && o.status !== 'cancelled' && user.role === 'customer' && (
        <p className="muted review-later">You can review this order once it&apos;s delivered.</p>
      )}
    </section>
  );
}

function BackLink({ role }) {
  if (role === 'customer') return <Link to="/orders">← My orders</Link>;
  if (role === 'manager') return <Link to="/manage/orders">← Incoming orders</Link>;
  return <Link to="/drivers">← Drivers</Link>;
}

function ReviewSection({ order, user }) {
  const existing = useApi(`/orders/${order.orderId}/review`);
  const [posted, setPosted] = useState(null);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);
  const review = posted ?? existing.data?.review ?? null;
  const isOwner = user.role === 'customer' && order.customerId === user.id;

  // "Leave a review" links to /orders/:id#review: scroll there once it's shown.
  const { hash } = useLocation();
  const sectionRef = useRef(null);
  const ready = Boolean(existing.data);
  useEffect(() => {
    if (ready && hash === '#review') sectionRef.current?.scrollIntoView({ block: 'start' });
  }, [ready, hash]);

  let content;
  if (existing.loading && !existing.data) content = <Status loading />;
  else if (existing.error) content = <Status error={existing.error} onRetry={existing.reload} />;
  else if (review) {
    content = (
      <>
        {posted && <p className="success-text" role="status">Thanks! Your review is posted.</p>}
        {alreadyReviewed && !posted && (
          <p className="notice-inline warning" role="status">This order already had a review, so yours wasn&apos;t posted. Here it is:</p>
        )}
        <ReviewCard review={review} />
      </>
    );
  } else if (isOwner) {
    content = (
      <ReviewForm
        order={order}
        customerId={user.id}
        onSubmitted={setPosted}
        onAlreadyReviewed={() => { setAlreadyReviewed(true); existing.reload(); }}
      />
    );
  } else {
    content = <p className="muted">The customer hasn&apos;t reviewed this order.</p>;
  }

  return (
    <section id="review" ref={sectionRef} className="review-section">
      <h2>{review ? (isOwner ? 'Your review' : 'Customer review') : isOwner ? 'Leave a review' : 'Review'}</h2>
      <div className="card">{content}</div>
    </section>
  );
}
