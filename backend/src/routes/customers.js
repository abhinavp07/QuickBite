// GET /api/customers/:id/orders?status=&limit=&offset=
import { Router } from 'express';
import { query } from '../db/postgres.js';
import { reviews } from '../db/mongo.js';
import { reviewedOrdersFilter, reviewedOrdersProjection } from '../queries/reviews.mongo.js';
import { HttpError } from '../middleware/errors.js';
import * as Q from '../queries/orders.js';
import { ORDER_STATUSES } from '../domain/orderStatus.js';
import { requireId, optionalEnum, optionalInt } from '../utils/validate.js';

const router = Router();

router.get('/:id/orders', async (req, res) => {
  const customerId = requireId(req.params.id, 'id');
  const status = optionalEnum(req.query.status, 'status', ORDER_STATUSES);
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 200 }) ?? 50;
  const offset = optionalInt(req.query.offset, 'offset', { min: 0 }) ?? 0;

  const [customer, orders, count] = await Promise.all([
    query(Q.GET_CUSTOMER_ID, [customerId]),
    query(Q.GET_CUSTOMER_ORDERS, [customerId, status, limit, offset]),
    query(Q.COUNT_CUSTOMER_ORDERS, [customerId, status]),
  ]);
  if (customer.rowCount === 0) throw new HttpError(404, `Customer ${customerId} not found.`);

  const reviewed = await reviewedOrderIds(
    orders.rows.filter((o) => o.status === 'delivered').map((o) => o.orderId),
  );
  res.json({
    orders: orders.rows.map((o) => ({
      ...o,
      reviewed: o.status === 'delivered' && reviewed ? reviewed.has(o.orderId) : null,
    })),
    total: count.rows[0].total,
    limit,
    offset,
  });
});

async function reviewedOrderIds(orderIds) {
  if (orderIds.length === 0) return new Set();
  try {
    const docs = await reviews.find(reviewedOrdersFilter(orderIds), { projection: reviewedOrdersProjection }).toArray();
    return new Set(docs.map((d) => d.orderId));
  } catch (err) {
    console.error(`Review lookup unavailable: ${err.message}`);
    return null;
  }
}

export default router;
