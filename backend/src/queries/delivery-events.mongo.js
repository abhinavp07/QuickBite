// MongoDB queries and documents for the delivery_events collection.
// Documents follow the design doc: { orderId, driverId?, type, location?,
// timestamp } plus type-specific fields, matching scripts/seed-mongo.js.

// Requirement (NoSQL): access pattern 3 — "tracking timeline for an order".
// Equality on orderId then ascending timestamp: exactly the
// { orderId: 1, timestamp: 1 } index, so MongoDB reads only this order's
// events, already in time order (no in-memory sort).
export const trackingFilter = (orderId) => ({ orderId });
export const trackingSort = { timestamp: 1 };

// Requirement (NoSQL): "App reads/writes NoSQL" — order events (write).
// Written after a new order commits in PostgreSQL.
export const orderPlacedEvent = ({ orderId, restaurantId, customerId, itemCount, timestamp }) => ({
  orderId,
  type: 'ORDER_PLACED',
  restaurantId,
  customerId,
  itemCount,
  timestamp,
});

// Event type logged for each order status the API can move to.
export const EVENT_TYPE_FOR_STATUS = {
  preparing: 'PREPARING',
  out_for_delivery: 'PICKED_UP',
  delivered: 'DELIVERED',
  cancelled: 'CANCELLED',
};

// Requirement (NoSQL): "App reads/writes NoSQL" — order events (write).
// Written after a status change commits in PostgreSQL. driverId appears
// once a driver has the order; a cancellation may carry a reason.
export function statusChangeEvent(status, { orderId, driverId, reason, timestamp }) {
  const doc = { orderId };
  if (driverId && (status === 'out_for_delivery' || status === 'delivered')) doc.driverId = driverId;
  doc.type = EVENT_TYPE_FOR_STATUS[status];
  if (status === 'cancelled' && reason) doc.reason = reason;
  doc.timestamp = timestamp;
  return doc;
}
