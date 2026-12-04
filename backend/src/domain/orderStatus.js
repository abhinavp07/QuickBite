// Order status rules (the CHECK constraint on orders.status lists the same values).

export const ORDER_STATUSES = ['placed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'];

// Allowed moves. Orders only move forward; they can be cancelled until a
// driver has picked them up. delivered and cancelled are final.
export const ALLOWED_TRANSITIONS = {
  placed: ['preparing', 'cancelled'],
  preparing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: [],
};

// Statuses in which a driver can be assigned or reassigned.
export const DRIVER_ASSIGNABLE_STATUSES = ['placed', 'preparing'];
