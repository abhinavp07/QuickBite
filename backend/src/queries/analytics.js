const DELIVERED_IN_RANGE = `
      o.status = 'delivered'
  AND ($1::int IS NULL OR o.restaurant_id = $1)
  AND o.placed_at >= ($2::date::timestamp AT TIME ZONE $4::text)
  AND o.placed_at <  (($3::date + 1)::timestamp AT TIME ZONE $4::text)
`;

// Requirement: Aggregation #2 — "Revenue over time"; User query #2 — "Dashboard date range".
export const REVENUE_OVER_TIME = `
  WITH periods AS (
    SELECT generate_series(date_trunc($5::text, $2::date::timestamp),
                           date_trunc($5::text, $3::date::timestamp),
                           ('1 ' || $5::text)::interval) AS period
  ),
  sales AS (
    SELECT date_trunc($5::text, o.placed_at AT TIME ZONE $4::text) AS period,
           SUM(o.subtotal) AS revenue,
           COUNT(*)        AS orders
    FROM orders o
    WHERE ${DELIVERED_IN_RANGE}
    GROUP BY 1
  )
  SELECT p.period::date               AS "periodStart",
         COALESCE(s.revenue, 0)       AS revenue,
         COALESCE(s.orders, 0)::int   AS orders
  FROM periods p
  LEFT JOIN sales s ON s.period = p.period
  ORDER BY p.period;
`;

// Requirement: Aggregation #2 — "Revenue over time"; User query #2 — "Dashboard date range" (KPI totals).
export const REVENUE_TOTALS = `
  SELECT COALESCE(SUM(o.subtotal), 0)      AS revenue,
         COUNT(*)::int                     AS orders,
         COALESCE(ROUND(AVG(o.subtotal), 2), 0) AS "avgOrderValue",
         COUNT(DISTINCT o.customer_id)::int AS customers
  FROM orders o
  WHERE ${DELIVERED_IN_RANGE};
`;

// Requirement: 3+ table op #2 — "Sales dashboard / top items"; Aggregation #1 — "Top items ranked with RANK()".
export const TOP_ITEMS = `
  WITH item_sales AS (
    SELECT mi.menu_item_id,
           mi.name,
           mi.category,
           r.restaurant_id,
           r.name                          AS restaurant_name,
           SUM(oi.quantity)                AS units_sold,
           SUM(oi.quantity * oi.unit_price) AS revenue,
           COUNT(DISTINCT o.order_id)      AS orders
    FROM restaurants r
    JOIN orders o       ON o.restaurant_id  = r.restaurant_id
    JOIN order_items oi ON oi.order_id      = o.order_id
    JOIN menu_items mi  ON mi.menu_item_id  = oi.menu_item_id
    WHERE ${DELIVERED_IN_RANGE}
    GROUP BY mi.menu_item_id, r.restaurant_id
  ),
  ranked AS (
    SELECT item_sales.*,
           RANK() OVER (ORDER BY units_sold DESC) AS units_rank,
           RANK() OVER (ORDER BY revenue DESC)    AS revenue_rank
    FROM item_sales
  )
  SELECT units_rank::int      AS rank,
         revenue_rank::int    AS "revenueRank",
         menu_item_id         AS "menuItemId",
         name,
         category,
         restaurant_id        AS "restaurantId",
         restaurant_name      AS "restaurantName",
         units_sold::int      AS "unitsSold",
         revenue,
         orders::int          AS orders
  FROM ranked
  WHERE units_rank <= $5
  ORDER BY units_rank, revenue DESC, name;
`;

// Requirement: Aggregation #2 — "driver leaderboard" (orders, drivers, restaurants).
export const DRIVER_LEADERBOARD = `
  WITH driver_stats AS (
    SELECT d.driver_id,
           d.name,
           d.vehicle_type,
           d.is_active,
           COUNT(*)                                                  AS deliveries,
           AVG(EXTRACT(EPOCH FROM o.delivered_at - o.placed_at) / 60) AS avg_minutes,
           SUM(o.tip)                                                AS total_tips,
           AVG(o.tip)                                                AS avg_tip,
           COUNT(DISTINCT r.restaurant_id)                           AS restaurants_served,
           mode() WITHIN GROUP (ORDER BY r.name)                     AS top_restaurant
    FROM drivers d
    JOIN orders o      ON o.driver_id     = d.driver_id
    JOIN restaurants r ON r.restaurant_id = o.restaurant_id
    WHERE ${DELIVERED_IN_RANGE}
    GROUP BY d.driver_id
  ),
  ranked AS (
    SELECT driver_stats.*,
           RANK() OVER (ORDER BY avg_minutes ASC)  AS speed_rank,
           RANK() OVER (ORDER BY deliveries DESC)  AS deliveries_rank,
           RANK() OVER (ORDER BY total_tips DESC)  AS tips_rank
    FROM driver_stats
  )
  SELECT (CASE $5::text WHEN 'deliveries' THEN deliveries_rank
                        WHEN 'tips'       THEN tips_rank
                        ELSE speed_rank END)::int AS rank,
         driver_id                   AS "driverId",
         name,
         vehicle_type                AS "vehicleType",
         is_active                   AS "isActive",
         deliveries::int             AS deliveries,
         ROUND(avg_minutes, 1)       AS "avgDeliveryMinutes",
         total_tips                  AS "totalTips",
         ROUND(avg_tip, 2)           AS "avgTip",
         restaurants_served::int     AS "restaurantsServed",
         top_restaurant              AS "topRestaurant",
         speed_rank::int             AS "speedRank",
         deliveries_rank::int        AS "deliveriesRank",
         tips_rank::int              AS "tipsRank"
  FROM ranked
  ORDER BY rank, name;
`;
