// How each order status is shown. The values are the ones the orders.status
// CHECK constraint allows, in lifecycle order (UI labels only; the orders
// themselves come from the API).
export const ORDER_STATUSES = [
  { value: 'placed', label: 'Placed', tone: 'info' },
  { value: 'preparing', label: 'Preparing', tone: 'info' },
  { value: 'out_for_delivery', label: 'Out for delivery', tone: 'active' },
  { value: 'delivered', label: 'Delivered', tone: 'ok' },
  { value: 'cancelled', label: 'Cancelled', tone: 'muted' },
];

const BY_VALUE = Object.fromEntries(ORDER_STATUSES.map((s) => [s.value, s]));
export const statusLabel = (value) => BY_VALUE[value]?.label ?? value;
export const statusTone = (value) => BY_VALUE[value]?.tone ?? 'muted';

// Orders still in progress (the order page refreshes these).
export const isActiveStatus = (value) => value !== 'delivered' && value !== 'cancelled';
