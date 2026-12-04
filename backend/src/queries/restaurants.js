// SQL for restaurants, cuisines and menus. Columns are aliased to camelCase
// so rows can be returned as JSON directly (matching the MongoDB documents).

// Delivery fee rule, as a SQL expression over a restaurants row aliased "r":
// $2.99, or $3.99 for price tier 3-4 restaurants. Shared (static text) by
// GET_RESTAURANT (shown in the cart) and INSERT_ORDER (charged), so the
// price the customer sees and the price charged can't drift apart.
export const DELIVERY_FEE_SQL = `CASE WHEN r.price_tier >= 3 THEN 3.99 ELSE 2.99 END`;

// Requirement: User query #1 — "Restaurant search + filters" (restaurants).
// Every filter is user-controlled and optional, and every value is a bind
// parameter; a NULL parameter turns its filter off, so this one static
// query covers every combination without building SQL from strings.
//   $1  search text: name or cuisine contains it, case-insensitive (NULL = any).
//       The caller escapes LIKE wildcards (% _ \) so they match literally.
//   $2  cuisine, exact match (NULL = any)
//   $3  price tier 1-4 (NULL = any)
// Open restaurants first, then alphabetical.
export const SEARCH_RESTAURANTS = `
  SELECT restaurant_id AS "restaurantId",
         name,
         cuisine,
         address,
         price_tier    AS "priceTier",
         is_open       AS "isOpen"
  FROM restaurants
  WHERE ($1::text IS NULL
         OR name    ILIKE '%' || $1 || '%' ESCAPE '\\'
         OR cuisine ILIKE '%' || $1 || '%' ESCAPE '\\')
    AND ($2::text     IS NULL OR cuisine    = $2)
    AND ($3::smallint IS NULL OR price_tier = $3)
  ORDER BY is_open DESC, name;
`;

// Requirement: none — supports the "view menu (SQL)" operation.
// One restaurant's header details for the menu page and cart, including the
// delivery fee an order would be charged; no row means 404.
export const GET_RESTAURANT = `
  SELECT r.restaurant_id      AS "restaurantId",
         r.name,
         r.cuisine,
         r.address,
         r.price_tier         AS "priceTier",
         r.is_open            AS "isOpen",
         ${DELIVERY_FEE_SQL}  AS "deliveryFee"
  FROM restaurants r
  WHERE r.restaurant_id = $1;
`;

// Requirement: none — supports the "view menu (SQL)" operation.
// A restaurant's menu as one row per category, items aggregated into a
// JSON array (GROUP BY + json_agg). $2 = TRUE also returns items that are
// soft-deleted (is_available = FALSE), for the manager's menu screen.
// Categories follow the usual menu order; unknown ones sit with the mains.
export const GET_MENU_BY_CATEGORY = `
  SELECT category,
         json_agg(json_build_object(
                    'menuItemId',  menu_item_id,
                    'name',        name,
                    'price',       price,
                    'isAvailable', is_available)
                  ORDER BY name) AS items
  FROM menu_items
  WHERE restaurant_id = $1
    AND (is_available OR $2::boolean)
  GROUP BY category
  ORDER BY CASE category
             WHEN 'Appetizer' THEN 1
             WHEN 'Soup'      THEN 2
             WHEN 'Salad'     THEN 3
             WHEN 'Side'      THEN 7
             WHEN 'Bread'     THEN 7
             WHEN 'Dessert'   THEN 8
             WHEN 'Drink'     THEN 9
             ELSE 5
           END,
           category;
`;

// Requirement: none — fills the cuisine filter for User query #1.
// Every cuisine that at least one restaurant serves, alphabetically.
export const LIST_CUISINES = `
  SELECT DISTINCT cuisine
  FROM restaurants
  ORDER BY cuisine;
`;
