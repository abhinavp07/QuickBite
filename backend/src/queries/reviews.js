// Requirement: none — review form validation.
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

// Requirement: none — per-dish rating validation.
export const GET_ORDER_DISHES = `
  SELECT mi.menu_item_id AS "menuItemId",
         mi.name
  FROM order_items oi
  JOIN menu_items mi ON mi.menu_item_id = oi.menu_item_id
  WHERE oi.order_id = $1;
`;
