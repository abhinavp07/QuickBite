// SQL for the "Acting as" user switcher (authentication is out of scope;
// any seeded user can be selected).

// Requirement: none — supports the "Acting as" switcher (Customer role).
export const LIST_CUSTOMERS = `
  SELECT customer_id AS "customerId",
         name,
         email
  FROM customers
  ORDER BY name;
`;

// Requirement: none — supports the "Acting as" switcher (Restaurant Manager
// role). Joins restaurants so the switcher can show which one each manages.
export const LIST_MANAGERS = `
  SELECT m.manager_id    AS "managerId",
         m.name,
         m.email,
         m.restaurant_id AS "restaurantId",
         r.name          AS "restaurantName"
  FROM restaurant_managers m
  JOIN restaurants r ON r.restaurant_id = m.restaurant_id
  ORDER BY r.name, m.name;
`;

// Requirement: none — supports the Administrator's "assign drivers to
// orders" screen (drivers are not a switcher role).
//   $1 TRUE = active drivers only, FALSE = all. Active drivers first.
export const LIST_DRIVERS = `
  SELECT driver_id    AS "driverId",
         name,
         vehicle_type AS "vehicleType",
         phone,
         is_active    AS "isActive"
  FROM drivers
  WHERE is_active OR NOT $1::boolean
  ORDER BY is_active DESC, name;
`;
