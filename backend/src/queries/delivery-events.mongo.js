// Requirement (NoSQL): access pattern 3 — "tracking timeline for an order".
export const trackingFilter = (orderId) => ({ orderId });
export const trackingSort = { timestamp: 1 };

// Requirement (NoSQL): "App reads/writes NoSQL" — order events (write).
export const orderPlacedEvent = ({ orderId, restaurantId, customerId, itemCount, timestamp }) => ({
  orderId,
  type: 'ORDER_PLACED',
  restaurantId,
  customerId,
  itemCount,
  timestamp,
});

export const EVENT_TYPE_FOR_STATUS = {
  preparing: 'PREPARING',
  out_for_delivery: 'PICKED_UP',
  delivered: 'DELIVERED',
  cancelled: 'CANCELLED',
};

// Requirement (NoSQL): "App reads/writes NoSQL" — order events (write).
export function statusChangeEvent(status, { orderId, driverId, reason, timestamp }) {
  const doc = { orderId };
  if (driverId && (status === 'out_for_delivery' || status === 'delivered')) doc.driverId = driverId;
  doc.type = EVENT_TYPE_FOR_STATUS[status];
  if (status === 'cancelled' && reason) doc.reason = reason;
  doc.timestamp = timestamp;
  return doc;
}
