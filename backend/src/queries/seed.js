// SQL used by scripts/seed-sql.js to load demo data into PostgreSQL.
//
// Bulk inserts pass one array per column and expand them with unnest(),
// so each table is loaded with a single parameterized statement instead
// of thousands of round trips. Primary keys are supplied explicitly so
// the script knows every id up front; SYNC_SEQUENCES then moves each
// SERIAL sequence past the highest id so later inserts don't collide.

// Requirement: TRUNCATE with RESTART IDENTITY / CASCADE (idempotent reset)
// Empties every QuickBite table and resets their SERIAL counters to 1.
export const TRUNCATE_ALL = `
  TRUNCATE order_items, orders, menu_items, restaurant_managers,
           drivers, restaurants, customers
  RESTART IDENTITY CASCADE;
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts all customers in one statement.
export const INSERT_CUSTOMERS = `
  INSERT INTO customers (customer_id, name, email, phone, address, created_at)
  SELECT *
  FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[]);
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts all restaurants in one statement.
export const INSERT_RESTAURANTS = `
  INSERT INTO restaurants (restaurant_id, name, cuisine, address, price_tier, is_open)
  SELECT *
  FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::smallint[], $6::boolean[]);
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts one manager per restaurant.
export const INSERT_MANAGERS = `
  INSERT INTO restaurant_managers (manager_id, restaurant_id, name, email)
  SELECT *
  FROM unnest($1::int[], $2::int[], $3::text[], $4::text[]);
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts every restaurant's menu.
export const INSERT_MENU_ITEMS = `
  INSERT INTO menu_items (menu_item_id, restaurant_id, name, category, price, is_available)
  SELECT *
  FROM unnest($1::int[], $2::int[], $3::text[], $4::text[], $5::numeric[], $6::boolean[]);
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts all delivery drivers.
export const INSERT_DRIVERS = `
  INSERT INTO drivers (driver_id, name, vehicle_type, phone, is_active)
  SELECT *
  FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::boolean[]);
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts all orders; driver_id and delivered_at arrays may contain NULLs.
export const INSERT_ORDERS = `
  INSERT INTO orders (order_id, customer_id, restaurant_id, driver_id, status,
                      placed_at, delivered_at, subtotal, delivery_fee, tip)
  SELECT *
  FROM unnest($1::int[], $2::int[], $3::int[], $4::int[], $5::text[],
              $6::timestamptz[], $7::timestamptz[], $8::numeric[], $9::numeric[], $10::numeric[]);
`;

// Requirement: bulk INSERT with parameterized arrays (unnest)
// Inserts all order line items, with the unit price charged at order time.
export const INSERT_ORDER_ITEMS = `
  INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
  SELECT *
  FROM unnest($1::int[], $2::int[], $3::int[], $4::numeric[]);
`;

// Requirement: sequence management (setval on SERIAL columns)
// Moves each SERIAL sequence to the table's highest id, since the seed
// inserted explicit ids. Multiple statements; takes no parameters.
export const SYNC_SEQUENCES = `
  SELECT setval(pg_get_serial_sequence('customers', 'customer_id'), MAX(customer_id)) FROM customers;
  SELECT setval(pg_get_serial_sequence('restaurants', 'restaurant_id'), MAX(restaurant_id)) FROM restaurants;
  SELECT setval(pg_get_serial_sequence('restaurant_managers', 'manager_id'), MAX(manager_id)) FROM restaurant_managers;
  SELECT setval(pg_get_serial_sequence('menu_items', 'menu_item_id'), MAX(menu_item_id)) FROM menu_items;
  SELECT setval(pg_get_serial_sequence('drivers', 'driver_id'), MAX(driver_id)) FROM drivers;
  SELECT setval(pg_get_serial_sequence('orders', 'order_id'), MAX(order_id)) FROM orders;
`;

// Requirement: aggregate with GROUP BY / HAVING (data-integrity check)
// Returns every order whose stored subtotal differs from the sum of its
// line items. An empty result means all subtotals are consistent.
export const FIND_SUBTOTAL_MISMATCHES = `
  SELECT o.order_id,
         o.subtotal,
         COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS items_total
  FROM orders o
  LEFT JOIN order_items oi ON oi.order_id = o.order_id
  GROUP BY o.order_id
  HAVING o.subtotal <> COALESCE(SUM(oi.quantity * oi.unit_price), 0);
`;

// Requirement: 3+ table JOIN with aggregation (json_agg) — used by
// scripts/seed-mongo.js so every review and delivery event references a
// real order. One row per order, with the customer's name, the
// restaurant's cuisine, and the order's dishes as a JSON array.
export const GET_ORDERS_FOR_MONGO_SEED = `
  SELECT o.order_id,
         o.customer_id,
         c.name        AS customer_name,
         o.restaurant_id,
         r.cuisine,
         o.driver_id,
         o.status,
         o.placed_at,
         o.delivered_at,
         json_agg(json_build_object('menuItemId', mi.menu_item_id, 'name', mi.name)
                  ORDER BY mi.menu_item_id) AS items
  FROM orders o
  JOIN customers   c  ON c.customer_id   = o.customer_id
  JOIN restaurants r  ON r.restaurant_id = o.restaurant_id
  JOIN order_items oi ON oi.order_id     = o.order_id
  JOIN menu_items  mi ON mi.menu_item_id = oi.menu_item_id
  GROUP BY o.order_id, c.name, r.cuisine
  ORDER BY o.order_id;
`;

// Requirement: scalar subqueries
// Row counts for every table, printed as the seed summary.
export const COUNT_ALL_TABLES = `
  SELECT (SELECT COUNT(*) FROM customers)::int           AS customers,
         (SELECT COUNT(*) FROM restaurants)::int         AS restaurants,
         (SELECT COUNT(*) FROM restaurant_managers)::int AS managers,
         (SELECT COUNT(*) FROM menu_items)::int          AS menu_items,
         (SELECT COUNT(*) FROM drivers)::int             AS drivers,
         (SELECT COUNT(*) FROM orders)::int              AS orders,
         (SELECT COUNT(*) FROM order_items)::int         AS order_items;
`;

// Requirement: aggregate with GROUP BY
// Number of orders in each status, most common first.
export const COUNT_ORDERS_BY_STATUS = `
  SELECT status, COUNT(*)::int AS orders
  FROM orders
  GROUP BY status
  ORDER BY orders DESC;
`;
