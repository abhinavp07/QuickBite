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
export const INSERT_MENU_ITEM = `
  INSERT INTO menu_items (restaurant_id, name, category, price, is_available)
  VALUES ($1, $2, $3, $4, $5)
  RETURNING ${MENU_ITEM_COLUMNS};
`;

// Requirement: CUD #2 — "Menu item CRUD" (update).
export const UPDATE_MENU_ITEM = `
  UPDATE menu_items
  SET name = $2, category = $3, price = $4, is_available = $5
  WHERE menu_item_id = $1
  RETURNING ${MENU_ITEM_COLUMNS};
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 1.
export const LOCK_MENU_ITEM = `
  SELECT ${MENU_ITEM_COLUMNS}
  FROM menu_items
  WHERE menu_item_id = $1
  FOR UPDATE;
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 2.
export const MENU_ITEM_HAS_ORDERS = `
  SELECT EXISTS (
    SELECT 1 FROM order_items WHERE menu_item_id = $1
  ) AS "hasOrders";
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 3a.
export const DELETE_MENU_ITEM = `
  DELETE FROM menu_items
  WHERE menu_item_id = $1;
`;

// Requirement: CUD #2 — "Menu item CRUD" (delete), step 3b.
export const SOFT_DELETE_MENU_ITEM = `
  UPDATE menu_items
  SET is_available = FALSE
  WHERE menu_item_id = $1
  RETURNING ${MENU_ITEM_COLUMNS};
`;
