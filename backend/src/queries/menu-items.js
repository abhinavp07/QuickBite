// SQL for the Restaurant Manager's menu management. Columns are aliased to
// camelCase for JSON. Every write relies on the schema's constraints
// (menu_items_price_ck: price > 0; fk2 to restaurants; fk7 RESTRICT from
// order_items), which the error handler turns into clear 400/409 responses.

const MENU_ITEM_COLUMNS = `
  menu_item_id  AS "menuItemId",
  restaurant_id AS "restaurantId",
  name,
  category,
  price,
  is_available  AS "isAvailable"
`;

// Requirement: none — check that the restaurant exists before adding to its menu.
export const GET_RESTAURANT_ID = `
  SELECT restaurant_id AS "restaurantId"
  FROM restaurants
  WHERE restaurant_id = $1;
`;

// Requirement: CUD #2 — "Menu item CRUD" (create).
//   $1 restaurant id   $2 name   $3 category   $4 price   $5 is_available
export const INSERT_MENU_ITEM = `
  INSERT INTO menu_items (restaurant_id, name, category, price, is_available)
  VALUES ($1, $2, $3, $4, $5)
  RETURNING ${MENU_ITEM_COLUMNS};
`;

// Requirement: CUD #2 — "Menu item CRUD" (update). Replaces every editable
// field; restaurant_id can't change. Past orders are unaffected by a price
// change because order_items keeps its own unit_price.
//   $1 menu item id   $2 name   $3 category   $4 price   $5 is_available
export const UPDATE_MENU_ITEM = `
  UPDATE menu_items
  SET name = $2, category = $3, price = $4, is_available = $5
  WHERE menu_item_id = $1
  RETURNING ${MENU_ITEM_COLUMNS};
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 1. Locks the row
// (FOR UPDATE) so a concurrent order, which takes FOR SHARE on the menu
// items it uses, can't slip in between the check and the delete.
export const LOCK_MENU_ITEM = `
  SELECT ${MENU_ITEM_COLUMNS}
  FROM menu_items
  WHERE menu_item_id = $1
  FOR UPDATE;
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 2. Has any order
// ever included this item? If so it must be kept (fk7 is ON DELETE RESTRICT).
export const MENU_ITEM_HAS_ORDERS = `
  SELECT EXISTS (
    SELECT 1 FROM order_items WHERE menu_item_id = $1
  ) AS "hasOrders";
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 3a. Never-ordered
// items are removed for real.
export const DELETE_MENU_ITEM = `
  DELETE FROM menu_items
  WHERE menu_item_id = $1;
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 3b. Items that have
// been ordered are soft-deleted: hidden from the customer menu, kept for
// order history.
export const SOFT_DELETE_MENU_ITEM = `
  UPDATE menu_items
  SET is_available = FALSE
  WHERE menu_item_id = $1
  RETURNING ${MENU_ITEM_COLUMNS};
`;
