// Restaurant Manager menu management.
// Requirement: CUD #2 — "Menu item CRUD" (menu_items).
//   POST   /api/restaurants/:id/menu-items   (createMenuItem, mounted by routes/restaurants.js)
//   PUT    /api/menu-items/:id
//   DELETE /api/menu-items/:id
//
// Body for POST and PUT: { name, category, price, isAvailable }
// (isAvailable is optional on POST and defaults to true; PUT replaces all four).
// Rule violations caught by the database, such as a price that isn't
// greater than 0, come back as 400 with the field and constraint named.
import { Router } from 'express';
import { query, withTransaction } from '../db/postgres.js';
import { HttpError } from '../middleware/errors.js';
import * as Q from '../queries/menu-items.js';
import {
  requireId, requireBody, bodyRequiredText, bodyBoolean, bodyDecimal,
} from '../utils/validate.js';

const router = Router();

// Validates the editable fields. Lengths match the VARCHAR columns.
function parseMenuItem(body, { isAvailableDefault } = {}) {
  return {
    name: bodyRequiredText(body.name, 'name', { maxLength: 120 }),
    category: bodyRequiredText(body.category, 'category', { maxLength: 50 }),
    price: bodyDecimal(body.price, 'price'),
    isAvailable: body.isAvailable === undefined && isAvailableDefault !== undefined
      ? isAvailableDefault
      : bodyBoolean(body.isAvailable, 'isAvailable'),
  };
}

// POST /api/restaurants/:id/menu-items → 201 { menuItem }
export async function createMenuItem(req, res) {
  const restaurantId = requireId(req.params.id, 'id');
  const item = parseMenuItem(requireBody(req), { isAvailableDefault: true });

  const restaurant = await query(Q.GET_RESTAURANT_ID, [restaurantId]);
  if (restaurant.rowCount === 0) throw new HttpError(404, `Restaurant ${restaurantId} not found.`);

  const { rows } = await query(Q.INSERT_MENU_ITEM, [
    restaurantId, item.name, item.category, item.price, item.isAvailable,
  ]);
  res.status(201).location(`/api/menu-items/${rows[0].menuItemId}`).json({ menuItem: rows[0] });
}

// PUT /api/menu-items/:id → 200 { menuItem }
// Setting isAvailable back to true restores a soft-deleted item.
router.put('/:id', async (req, res) => {
  const menuItemId = requireId(req.params.id, 'id');
  const item = parseMenuItem(requireBody(req));

  const { rows } = await query(Q.UPDATE_MENU_ITEM, [
    menuItemId, item.name, item.category, item.price, item.isAvailable,
  ]);
  if (rows.length === 0) throw new HttpError(404, `Menu item ${menuItemId} not found.`);
  res.json({ menuItem: rows[0] });
});

// DELETE /api/menu-items/:id
//   never ordered      → row deleted:            200 { menuItemId, result: "deleted" }
//   ordered before     → soft-deleted (hidden):  200 { menuItemId, result: "deactivated", menuItem }
// so past orders keep their line items (fk7 is ON DELETE RESTRICT).
router.delete('/:id', async (req, res) => {
  const menuItemId = requireId(req.params.id, 'id');

  const outcome = await withTransaction(async (db) => {
    const locked = await db.query(Q.LOCK_MENU_ITEM, [menuItemId]);
    if (locked.rowCount === 0) throw new HttpError(404, `Menu item ${menuItemId} not found.`);

    const { hasOrders } = (await db.query(Q.MENU_ITEM_HAS_ORDERS, [menuItemId])).rows[0];
    if (hasOrders) {
      const { rows } = await db.query(Q.SOFT_DELETE_MENU_ITEM, [menuItemId]);
      return { menuItemId, result: 'deactivated', menuItem: rows[0] };
    }
    await db.query(Q.DELETE_MENU_ITEM, [menuItemId]);
    return { menuItemId, result: 'deleted' };
  });

  res.json(outcome);
});

export default router;
