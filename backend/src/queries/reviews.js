// SQL used to validate reviews before they are written to MongoDB
// ("write review: SQL validation + MongoDB insert" in the design doc).
// MongoDB can't enforce foreign keys, so the backend checks PostgreSQL first.

// Requirement: none — validation for the review form (NoSQL "App
// reads/writes NoSQL"). The order, who placed it, its status and
// restaurant, and the customer's name (copied into the review document).
export const GET_ORDER_FOR_REVIEW = `
  SELECT o.order_id      AS "orderId",
         o.customer_id   AS "customerId",
         o.restaurant_id AS "restaurantId",
         o.status,
         c.name          AS "customerName"
  FROM orders o
  JOIN customers c ON c.customer_id = o.customer_id
  WHERE o.order_id = $1;
`;

// Requirement: none — validation for per-dish ratings: the dishes that were
// actually in this order, with their names (copied into dishRatings).
export const GET_ORDER_DISHES = `
  SELECT mi.menu_item_id AS "menuItemId",
         mi.name
  FROM order_items oi
  JOIN menu_items mi ON mi.menu_item_id = oi.menu_item_id
  WHERE oi.order_id = $1;
`;
