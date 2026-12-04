// SQL for placing, reading and updating orders. Columns are aliased to
// camelCase for JSON.
import { DELIVERY_FEE_SQL } from './restaurants.js';

// ---------------------------------------------------------------------
// Order detail / history (shared SELECT, static text only)
// ---------------------------------------------------------------------

// One row per order: totals, customer (name and delivery address, for the
// restaurant's incoming orders), restaurant, driver (NULL until assigned) and
// line items aggregated into JSON. Joins 6 tables; drivers is a LEFT JOIN
// because orders start unassigned. Combined below with a WHERE clause.
const ORDER_SELECT = `
  SELECT o.order_id                                AS "orderId",
         o.status,
         o.placed_at                               AS "placedAt",
         o.delivered_at                            AS "deliveredAt",
         o.subtotal,
         o.delivery_fee                            AS "deliveryFee",
         o.tip,
         o.subtotal + o.delivery_fee + o.tip       AS total,
         o.customer_id                             AS "customerId",
         json_build_object('customerId', c.customer_id,
                           'name',       c.name,
                           'address',    c.address)         AS customer,
         json_build_object('restaurantId', r.restaurant_id,
                           'name',         r.name,
                           'cuisine',      r.cuisine)       AS restaurant,
         CASE WHEN d.driver_id IS NULL THEN NULL
              ELSE json_build_object('driverId',    d.driver_id,
                                     'name',        d.name,
                                     'vehicleType', d.vehicle_type,
                                     'phone',       d.phone)
         END                                       AS driver,
         json_agg(json_build_object('menuItemId', mi.menu_item_id,
                                    'name',       mi.name,
                                    'quantity',   oi.quantity,
                                    'unitPrice',  oi.unit_price,
                                    'lineTotal',  oi.quantity * oi.unit_price)
                  ORDER BY mi.name)                AS items
  FROM orders o
  JOIN customers c         ON c.customer_id   = o.customer_id
  JOIN restaurants r       ON r.restaurant_id = o.restaurant_id
  LEFT JOIN drivers d      ON d.driver_id     = o.driver_id
  JOIN order_items oi      ON oi.order_id     = o.order_id
  JOIN menu_items mi       ON mi.menu_item_id = oi.menu_item_id
`;
const ORDER_GROUP_BY = `GROUP BY o.order_id, c.customer_id, r.restaurant_id, d.driver_id`;

// Requirement: 3+ table op #1 — "Order history/detail" (orders, order_items,
// menu_items, restaurants, drivers). One order by id; no row means 404.
export const GET_ORDER = `
  ${ORDER_SELECT}
  WHERE o.order_id = $1
  ${ORDER_GROUP_BY};
`;

// Requirement: 3+ table op #1 — "Order history/detail" (orders, order_items,
// menu_items, restaurants, drivers), and User query #2 — "order status
// filter" (orders).
//   $1 customer id   $2 status or NULL for all   $3 limit   $4 offset
// Newest first. Uses the orders(customer_id) B-tree index.
export const GET_CUSTOMER_ORDERS = `
  ${ORDER_SELECT}
  WHERE o.customer_id = $1
    AND ($2::text IS NULL OR o.status = $2)
  ${ORDER_GROUP_BY}
  ORDER BY o.placed_at DESC, o.order_id DESC
  LIMIT $3 OFFSET $4;
`;

// Requirement: 3+ table op #1 — "Order history/detail" (orders, order_items,
// menu_items, restaurants, drivers, customers), and User query #2 — "order
// status filter" (orders). A restaurant's incoming orders, for its manager.
//   $1 restaurant id
//   $2 statuses to include, as a text array, or NULL for all
//   $3 limit   $4 offset
//   $5 TRUE = oldest first (the work queue), FALSE = newest first
// Uses the orders(restaurant_id, placed_at) B-tree index.
export const GET_RESTAURANT_ORDERS = `
  ${ORDER_SELECT}
  WHERE o.restaurant_id = $1
    AND ($2::text[] IS NULL OR o.status = ANY($2::text[]))
  ${ORDER_GROUP_BY}
  ORDER BY CASE WHEN $5::boolean THEN o.placed_at END ASC,
           o.placed_at DESC,
           o.order_id
  LIMIT $3 OFFSET $4;
`;

// Requirement: User query #2 — "order status filter" (orders).
// Number of a restaurant's orders in each status, for the filter tabs and
// for paging through GET_RESTAURANT_ORDERS. Statuses with no orders are absent.
export const COUNT_RESTAURANT_ORDERS_BY_STATUS = `
  SELECT status, COUNT(*)::int AS count
  FROM orders
  WHERE restaurant_id = $1
  GROUP BY status;
`;

// Requirement: User query #2 — "order status filter" (orders).
// Total matching orders, for paging through GET_CUSTOMER_ORDERS.
export const COUNT_CUSTOMER_ORDERS = `
  SELECT COUNT(*)::int AS total
  FROM orders
  WHERE customer_id = $1
    AND ($2::text IS NULL OR status = $2);
`;

// ---------------------------------------------------------------------
// Place order — CUD #1, all inside one transaction
// ---------------------------------------------------------------------

// Requirement: CUD #1 — "Place order (transaction)", step 1.
// Checks the customer exists.
export const GET_CUSTOMER_ID = `
  SELECT customer_id AS "customerId"
  FROM customers
  WHERE customer_id = $1;
`;

// Requirement: CUD #1 — "Place order (transaction)", step 2.
// Reads the restaurant and takes a share lock on it, so it can't be
// closed or deleted until the order commits.
export const LOCK_RESTAURANT_FOR_ORDER = `
  SELECT restaurant_id AS "restaurantId",
         is_open       AS "isOpen"
  FROM restaurants
  WHERE restaurant_id = $1
  FOR SHARE;
`;

// Requirement: CUD #1 — "Place order (transaction)", step 3: look up
// current prices. Only items on this restaurant's menu are returned. The
// share lock stops a concurrent edit from changing a price or availability
// between this check and the insert below.
//   $1 restaurant id   $2 menu item ids (int[])
export const LOCK_MENU_ITEMS_FOR_ORDER = `
  SELECT menu_item_id AS "menuItemId",
         name,
         price,
         is_available AS "isAvailable"
  FROM menu_items
  WHERE restaurant_id = $1
    AND menu_item_id = ANY($2::int[])
  FOR SHARE;
`;

// Requirement: CUD #1 — "Place order (transaction)", step 4: insert the
// order. Starts with subtotal 0 (set in step 6) and status 'placed'.
// Delivery fee: DELIVERY_FEE_SQL ($2.99, or $3.99 for price tier 3-4).
//   $1 customer id   $2 restaurant id   $3 tip
export const INSERT_ORDER = `
  INSERT INTO orders (customer_id, restaurant_id, status, delivery_fee, tip)
  SELECT $1, r.restaurant_id, 'placed',
         ${DELIVERY_FEE_SQL},
         $3
  FROM restaurants r
  WHERE r.restaurant_id = $2
  RETURNING order_id AS "orderId", placed_at AS "placedAt";
`;

// Requirement: CUD #1 — "Place order (transaction)", step 5: insert all
// line items in one statement, copying each item's CURRENT menu price into
// unit_price (the price snapshot). Prices come from the database, never
// from the client. Unavailable or other-restaurant items are skipped, so
// the caller compares rowCount with the number requested.
//   $1 order id   $2 menu item ids (int[])   $3 quantities (int[])   $4 restaurant id
export const INSERT_ORDER_ITEMS_AT_CURRENT_PRICE = `
  INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
  SELECT $1, mi.menu_item_id, req.quantity, mi.price
  FROM unnest($2::int[], $3::int[]) AS req(menu_item_id, quantity)
  JOIN menu_items mi ON mi.menu_item_id = req.menu_item_id
  WHERE mi.restaurant_id = $4
    AND mi.is_available;
`;

// Requirement: CUD #1 — "Place order (transaction)", step 6: compute the
// subtotal from the inserted line items (exact NUMERIC arithmetic), so
// subtotal always equals SUM(quantity * unit_price).
export const SET_ORDER_SUBTOTAL = `
  UPDATE orders o
  SET subtotal = s.total
  FROM (SELECT SUM(quantity * unit_price) AS total
        FROM order_items
        WHERE order_id = $1) s
  WHERE o.order_id = $1;
`;

// ---------------------------------------------------------------------
// Update order — CUD #2
// ---------------------------------------------------------------------

// Requirement: CUD #2 — "update/cancel order". Reads an order's current
// status and locks the row (FOR UPDATE) so two status changes can't both
// pass the transition check.
export const LOCK_ORDER = `
  SELECT order_id  AS "orderId",
         status,
         driver_id AS "driverId"
  FROM orders
  WHERE order_id = $1
  FOR UPDATE;
`;

// Requirement: CUD #2 — "update/cancel order". Sets the new status;
// delivered_at is stamped when (and only when) the order is delivered.
// Returns the time of the change for the matching MongoDB event.
//   $1 order id   $2 new status
export const UPDATE_ORDER_STATUS = `
  UPDATE orders
  SET status       = $2::text,
      delivered_at = CASE WHEN $2::text = 'delivered'
                          THEN GREATEST(now(), placed_at)
                          ELSE delivered_at END
  WHERE order_id = $1
  RETURNING COALESCE(delivered_at, now()) AS "changedAt";
`;

// Requirement: CUD #2 — "update/cancel order" (assign driver, an
// Administrator operation). Only orders not yet out for delivery can be
// (re)assigned; zero rows updated means the order is missing or too far along.
//   $1 order id   $2 driver id
export const ASSIGN_DRIVER = `
  UPDATE orders
  SET driver_id = $2
  WHERE order_id = $1
    AND status IN ('placed', 'preparing')
  RETURNING order_id AS "orderId";
`;

// Requirement: none — validation for assigning a driver.
export const GET_DRIVER = `
  SELECT driver_id AS "driverId",
         is_active AS "isActive"
  FROM drivers
  WHERE driver_id = $1;
`;

// Requirement: none — existence/status check (404 vs 409 decisions, and
// "the backend checks PostgreSQL first" before reading MongoDB tracking).
export const GET_ORDER_STATUS = `
  SELECT order_id AS "orderId",
         status
  FROM orders
  WHERE order_id = $1;
`;
