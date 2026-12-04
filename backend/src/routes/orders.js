// Orders:
//   POST  /api/orders                place an order (CUD #1, one SQL transaction)
//   GET   /api/orders/:id            order detail
//   PATCH /api/orders/:id/status     advance or cancel (CUD #2)
//   PATCH /api/orders/:id/driver     assign a driver
//   GET   /api/orders/:id/tracking   delivery_events timeline (MongoDB)
//   GET   /api/orders/:id/review     the order's review or null (handler in routes/reviews.js)
//   GET   /api/restaurants/:id/orders  incoming orders for a manager (listRestaurantOrders,
//                                      mounted by routes/restaurants.js)
//
// PostgreSQL is the source of truth. MongoDB events are written after the
// SQL transaction commits; there are no cross-database transactions, so if
// that write fails the order change still stands and the response says
// trackingEventLogged: false (see "Tradeoffs" in the design doc).
import { Router } from 'express';
import { query, withTransaction } from '../db/postgres.js';
import { deliveryEvents } from '../db/mongo.js';
import { HttpError } from '../middleware/errors.js';
import * as Q from '../queries/orders.js';
import * as Events from '../queries/delivery-events.mongo.js';
import { orderReview } from './reviews.js';
import { ALLOWED_TRANSITIONS, ORDER_STATUSES, DRIVER_ASSIGNABLE_STATUSES } from '../domain/orderStatus.js';
import { GET_RESTAURANT_ID } from '../queries/menu-items.js';
import {
  requireId, requireBody, bodyInt, bodyMoney, bodyEnum, bodyText, optionalString, optionalInt, optionalEnum,
} from '../utils/validate.js';

const router = Router();

const MAX_LINE_ITEMS = 50;
const MAX_QUANTITY = 20;

// Inserts one delivery event; returns false (and logs) instead of throwing.
async function logDeliveryEvent(doc) {
  try {
    await deliveryEvents.insertOne(doc);
    return true;
  } catch (err) {
    console.error(`delivery_events insert failed for order ${doc.orderId}: ${err.message}`);
    return false;
  }
}

async function getOrderOr404(orderId) {
  const { rows } = await query(Q.GET_ORDER, [orderId]);
  if (rows.length === 0) throw new HttpError(404, `Order ${orderId} not found.`);
  return rows[0];
}

// Validates { customerId, restaurantId, items: [{ menuItemId, quantity }], tip? }.
function parseNewOrder(body) {
  const customerId = bodyInt(body.customerId, 'customerId');
  const restaurantId = bodyInt(body.restaurantId, 'restaurantId');
  const tip = bodyMoney(body.tip, 'tip');

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new HttpError(400, 'items must be a non-empty array.');
  }
  if (body.items.length > MAX_LINE_ITEMS) {
    throw new HttpError(400, `An order can have at most ${MAX_LINE_ITEMS} different items.`);
  }
  const items = body.items.map((item, i) => {
    if (item === null || typeof item !== 'object') throw new HttpError(400, `items[${i}] must be an object.`);
    return {
      menuItemId: bodyInt(item.menuItemId, `items[${i}].menuItemId`),
      quantity: bodyInt(item.quantity, `items[${i}].quantity`, { min: 1, max: MAX_QUANTITY }),
    };
  });
  const ids = items.map((it) => it.menuItemId);
  const duplicate = ids.find((id, i) => ids.indexOf(id) !== i);
  if (duplicate !== undefined) {
    throw new HttpError(400, `Menu item ${duplicate} appears more than once; send one line with a larger quantity.`);
  }
  return { customerId, restaurantId, tip, items };
}

// POST /api/orders
// Requirement: CUD #1 — "Place order (transaction)" (orders, order_items).
// Body: { customerId, restaurantId, items: [{ menuItemId, quantity }], tip? }
// 201 → { order, trackingEventLogged }
router.post('/', async (req, res) => {
  const { customerId, restaurantId, tip, items } = parseNewOrder(requireBody(req));
  const menuItemIds = items.map((it) => it.menuItemId);

  // BEGIN … COMMIT; any thrown error rolls everything back, so no partial order.
  const placed = await withTransaction(async (db) => {
    const customer = await db.query(Q.GET_CUSTOMER_ID, [customerId]);
    if (customer.rowCount === 0) throw new HttpError(400, `Customer ${customerId} does not exist.`);

    const restaurant = await db.query(Q.LOCK_RESTAURANT_FOR_ORDER, [restaurantId]);
    if (restaurant.rowCount === 0) throw new HttpError(400, `Restaurant ${restaurantId} does not exist.`);
    if (!restaurant.rows[0].isOpen) throw new HttpError(409, 'This restaurant is closed and not taking orders.');

    // Look up current prices (and lock those menu rows until COMMIT).
    const menu = await db.query(Q.LOCK_MENU_ITEMS_FOR_ORDER, [restaurantId, menuItemIds]);
    const byId = new Map(menu.rows.map((m) => [m.menuItemId, m]));
    for (const id of menuItemIds) {
      const m = byId.get(id);
      if (!m) throw new HttpError(400, `Menu item ${id} is not on this restaurant's menu.`);
      if (!m.isAvailable) throw new HttpError(409, `${m.name} is no longer available.`);
    }

    const order = (await db.query(Q.INSERT_ORDER, [customerId, restaurantId, tip])).rows[0];

    const inserted = await db.query(Q.INSERT_ORDER_ITEMS_AT_CURRENT_PRICE, [
      order.orderId, menuItemIds, items.map((it) => it.quantity), restaurantId,
    ]);
    if (inserted.rowCount !== items.length) {
      // Can't happen while the rows are locked; guard anyway.
      throw new HttpError(409, 'The menu changed while placing the order. Please try again.');
    }

    await db.query(Q.SET_ORDER_SUBTOTAL, [order.orderId]);
    return order;
  });

  const trackingEventLogged = await logDeliveryEvent(Events.orderPlacedEvent({
    orderId: placed.orderId,
    restaurantId,
    customerId,
    itemCount: items.length,
    timestamp: placed.placedAt,
  }));

  const order = await getOrderOr404(placed.orderId);
  res.status(201).location(`/api/orders/${placed.orderId}`).json({ order, trackingEventLogged });
});

// What can be done next with an order, from the status rules, so the
// manager's screen offers exactly the actions the API will accept.
const withActions = (order) => ({
  ...order,
  nextStatuses: ALLOWED_TRANSITIONS[order.status],
  canAssignDriver: DRIVER_ASSIGNABLE_STATUSES.includes(order.status),
});

// "?status=placed,preparing" → ['placed', 'preparing']; missing → null (all).
function parseStatusList(value) {
  const text = optionalString(value, 'status', { maxLength: 100 });
  if (text === null) return null;
  const statuses = [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))];
  const unknown = statuses.find((s) => !ORDER_STATUSES.includes(s));
  if (unknown !== undefined || statuses.length === 0) {
    throw new HttpError(400, `status must be a comma-separated list of: ${ORDER_STATUSES.join(', ')}.`);
  }
  return statuses;
}

// GET /api/restaurants/:id/orders?status=placed,preparing&sort=oldest|newest&limit=&offset=
// Requirement: 3+ table op #1 — "Order history/detail" and User query #2 —
// "order status filter": the restaurant manager's incoming orders.
// → { restaurantId, orders: [{ ...order, nextStatuses, canAssignDriver }],
//     total, statusCounts: { placed, preparing, ... }, limit, offset }
// sort defaults to newest first; "oldest" gives the work queue order.
export async function listRestaurantOrders(req, res) {
  const restaurantId = requireId(req.params.id, 'id');
  const statuses = parseStatusList(req.query.status);
  const oldestFirst = (optionalEnum(req.query.sort, 'sort', ['oldest', 'newest']) ?? 'newest') === 'oldest';
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 200 }) ?? 50;
  const offset = optionalInt(req.query.offset, 'offset', { min: 0 }) ?? 0;

  const [restaurant, orders, counts] = await Promise.all([
    query(GET_RESTAURANT_ID, [restaurantId]),
    query(Q.GET_RESTAURANT_ORDERS, [restaurantId, statuses, limit, offset, oldestFirst]),
    query(Q.COUNT_RESTAURANT_ORDERS_BY_STATUS, [restaurantId]),
  ]);
  if (restaurant.rowCount === 0) throw new HttpError(404, `Restaurant ${restaurantId} not found.`);

  const statusCounts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]));
  for (const row of counts.rows) statusCounts[row.status] = row.count;
  const total = (statuses ?? ORDER_STATUSES).reduce((sum, s) => sum + statusCounts[s], 0);

  res.json({
    restaurantId, orders: orders.rows.map(withActions), total, statusCounts, limit, offset,
  });
}

// GET /api/orders/:id
// Requirement: 3+ table op #1 — "Order history/detail".
router.get('/:id', async (req, res) => {
  const orderId = requireId(req.params.id, 'id');
  res.json(await getOrderOr404(orderId));
});

// PATCH /api/orders/:id/status
// Requirement: CUD #2 — "update/cancel order" (orders), plus a matching
// delivery_events document (MongoDB write).
// Body: { status, reason? }  (reason is kept on CANCELLED events)
// 200 → { order, trackingEventLogged }
router.patch('/:id/status', async (req, res) => {
  const orderId = requireId(req.params.id, 'id');
  const body = requireBody(req);
  const status = bodyEnum(body.status, 'status', ORDER_STATUSES);
  const reason = bodyText(body.reason, 'reason', { maxLength: 200 });

  const change = await withTransaction(async (db) => {
    const current = await db.query(Q.LOCK_ORDER, [orderId]);
    if (current.rowCount === 0) throw new HttpError(404, `Order ${orderId} not found.`);
    const { status: from, driverId } = current.rows[0];

    if (!ALLOWED_TRANSITIONS[from].includes(status)) {
      const allowed = ALLOWED_TRANSITIONS[from];
      throw new HttpError(409, `Cannot change an order from ${from} to ${status}.`, {
        currentStatus: from,
        allowed,
      });
    }
    if (status === 'out_for_delivery' && driverId === null) {
      throw new HttpError(409, 'Assign a driver before sending the order out for delivery.');
    }

    const updated = await db.query(Q.UPDATE_ORDER_STATUS, [orderId, status]);
    return { driverId, changedAt: updated.rows[0].changedAt };
  });

  const trackingEventLogged = await logDeliveryEvent(Events.statusChangeEvent(status, {
    orderId,
    driverId: change.driverId,
    reason,
    timestamp: change.changedAt,
  }));

  res.json({ order: await getOrderOr404(orderId), trackingEventLogged });
});

// PATCH /api/orders/:id/driver
// Requirement: CUD #2 — "update/cancel order" (assign driver, an
// Administrator operation; SQL only, per the design doc).
// Body: { driverId }  → 200 { order }
router.patch('/:id/driver', async (req, res) => {
  const orderId = requireId(req.params.id, 'id');
  const driverId = bodyInt(requireBody(req).driverId, 'driverId');

  const driver = await query(Q.GET_DRIVER, [driverId]);
  if (driver.rowCount === 0) throw new HttpError(400, `Driver ${driverId} does not exist.`);
  if (!driver.rows[0].isActive) throw new HttpError(409, `Driver ${driverId} is not active.`);

  const assigned = await query(Q.ASSIGN_DRIVER, [orderId, driverId]);
  if (assigned.rowCount === 0) {
    const order = await query(Q.GET_ORDER_STATUS, [orderId]);
    if (order.rowCount === 0) throw new HttpError(404, `Order ${orderId} not found.`);
    throw new HttpError(409, `Drivers can only be assigned while an order is `
      + `${DRIVER_ASSIGNABLE_STATUSES.join(' or ')}; this one is ${order.rows[0].status}.`);
  }

  res.json({ order: await getOrderOr404(orderId) });
});

// GET /api/orders/:id/tracking
// Requirement (NoSQL): access pattern 3 — "tracking timeline for an order",
// served by the { orderId: 1, timestamp: 1 } index. PostgreSQL is checked
// first so unknown orders are a 404, not an empty timeline.
// → { orderId, status, events: [...] } (oldest first)
router.get('/:id/tracking', async (req, res) => {
  const orderId = requireId(req.params.id, 'id');
  const order = await query(Q.GET_ORDER_STATUS, [orderId]);
  if (order.rowCount === 0) throw new HttpError(404, `Order ${orderId} not found.`);

  const events = await deliveryEvents
    .find(Events.trackingFilter(orderId), { projection: { _id: 0 } })
    .sort(Events.trackingSort)
    .toArray();
  res.json({ orderId, status: order.rows[0].status, events });
});

router.get('/:id/review', orderReview);

export default router;
