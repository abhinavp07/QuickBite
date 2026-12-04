import { useState } from 'react';
import { formatDateTime, plural } from '../format.js';
import { isActiveStatus } from '../orderStatus.js';

// Vertical delivery timeline from GET /api/orders/:id/tracking
// (delivery_events, oldest first). Event documents differ by type, so each
// type reads only the fields it has. Consecutive LOCATION_PING events are
// folded into one "On the way" step that can be expanded.
// While the order is active, the steps still to come are shown greyed out.

const time = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const minutesBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);

// [lng, lat] GeoJSON point → link to the spot on OpenStreetMap.
function MapLink({ location }) {
  if (location?.type !== 'Point') return null;
  const [lng, lat] = location.coordinates;
  return (
    <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`} target="_blank" rel="noreferrer">
      {lat.toFixed(4)}, {lng.toFixed(4)}
    </a>
  );
}

const DROPOFF = { handed_to_customer: 'Handed to the customer', left_at_door: 'Left at the door' };

function describe(event, driverName) {
  switch (event.type) {
    case 'ORDER_PLACED':
      return { title: 'Order placed', detail: event.itemCount ? plural(event.itemCount, 'item') : null };
    case 'PREPARING':
      return {
        title: 'Restaurant is preparing your food',
        detail: event.estimatedPrepMinutes ? `Ready in about ${event.estimatedPrepMinutes} min` : null,
      };
    case 'PICKED_UP':
      return {
        title: 'Picked up — out for delivery',
        detail: <>by {driverName(event.driverId)}{event.location && <> · <MapLink location={event.location} /></>}</>,
      };
    case 'DELIVERED':
      return {
        title: 'Delivered',
        detail: DROPOFF[event.dropoff] ?? null,
        tone: 'ok',
      };
    case 'CANCELLED':
      return {
        title: `Cancelled${event.cancelledBy ? ` by the ${event.cancelledBy}` : ''}`,
        detail: event.reason ?? null,
        tone: 'muted',
      };
    default:
      return { title: event.type.replace(/_/g, ' ').toLowerCase(), detail: null };
  }
}

// Later steps that haven't happened yet, by order status.
const UPCOMING = [
  { type: 'PREPARING', title: 'Restaurant prepares your food' },
  { type: 'PICKED_UP', title: 'Driver picks it up' },
  { type: 'DELIVERED', title: 'Delivered' },
];

function PingGroup({ pings, placedAt }) {
  const [open, setOpen] = useState(false);
  const last = pings[pings.length - 1];
  return (
    <li className="timeline-step">
      <div className="timeline-dot" aria-hidden="true" />
      <div className="timeline-body">
        <div className="timeline-title">On the way</div>
        <div className="muted small">
          {plural(pings.length, 'location update')}, latest {time(last.timestamp)} · <MapLink location={last.location} />
        </div>
        <button type="button" className="link-button small" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide updates' : 'Show updates'}
        </button>
        {open && (
          <ol className="ping-list">
            {pings.map((p) => (
              <li key={String(p.timestamp)}>
                <span>{time(p.timestamp)}</span> <MapLink location={p.location} />{' '}
                <span className="muted">+{minutesBetween(placedAt, p.timestamp)} min</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </li>
  );
}

export default function DeliveryTimeline({ events, order }) {
  const driverName = (driverId) => (order.driver && order.driver.driverId === driverId
    ? order.driver.name : `driver #${driverId}`);

  // Fold runs of LOCATION_PING into one group.
  const steps = [];
  for (const e of events) {
    const prev = steps[steps.length - 1];
    if (e.type === 'LOCATION_PING') {
      if (prev?.pings) prev.pings.push(e);
      else steps.push({ pings: [e], key: `pings-${e.timestamp}` });
    } else {
      steps.push({ event: e, key: `${e.type}-${e.timestamp}` });
    }
  }

  const seen = new Set(events.map((e) => e.type));
  const upcoming = isActiveStatus(order.status) ? UPCOMING.filter((u) => !seen.has(u.type)) : [];

  if (events.length === 0 && upcoming.length === 0) {
    return <p className="muted">No tracking updates for this order.</p>;
  }

  return (
    <ol className="timeline">
      {steps.map((s) => {
        if (s.pings) return <PingGroup key={s.key} pings={s.pings} placedAt={order.placedAt} />;
        const { title, detail, tone } = describe(s.event, driverName);
        const after = minutesBetween(order.placedAt, s.event.timestamp);
        return (
          <li key={s.key} className={`timeline-step${tone ? ` tone-${tone}` : ''}`}>
            <div className="timeline-dot" aria-hidden="true" />
            <div className="timeline-body">
              <div className="timeline-title">{title}</div>
              <div className="muted small">
                <time dateTime={new Date(s.event.timestamp).toISOString()}>{formatDateTime(s.event.timestamp)}</time>
                {s.event.type !== 'ORDER_PLACED' && after >= 0 && <> · +{after} min</>}
              </div>
              {detail && <div className="small">{detail}</div>}
            </div>
          </li>
        );
      })}
      {upcoming.map((u) => (
        <li key={u.type} className="timeline-step upcoming">
          <div className="timeline-dot" aria-hidden="true" />
          <div className="timeline-body"><div className="timeline-title">{u.title}</div></div>
        </li>
      ))}
    </ol>
  );
}
