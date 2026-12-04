// Seeds PostgreSQL with realistic demo data for QuickBite.
//
//   npm run seed:sql                 # wipe all tables and reseed
//   npm run seed:sql -- --dry-run    # generate and check the data, no database needed
//   SEED=7 npm run seed:sql          # a different (but repeatable) data set
//
// Idempotent: every run truncates all tables first, then inserts everything
// in one transaction, so a failed run leaves the database unchanged.
// Connects with DATABASE_URL, or builds a URL from POSTGRES_* in .env.
// All SQL lives in backend/src/queries/seed.js (project rule).

import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { faker } from '@faker-js/faker';
import * as Q from '../backend/src/queries/seed.js';

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------
const SEED = Number(process.env.SEED ?? 42);
const DRY_RUN = process.argv.includes('--dry-run');

const NUM_RESTAURANTS = 15;
const NUM_CLOSED_RESTAURANTS = 2; // is_open = false: have history, take no new orders
const NUM_CUSTOMERS = 200;
const NUM_DRIVERS = 25;
const NUM_INACTIVE_DRIVERS = 3; // left recently; appear only on older orders
const NUM_ORDERS = 30000; // enough delivered orders for ~20,000 MongoDB reviews
const NUM_LIVE_ORDERS = 15; // placed in the last hour, still in progress
const MENU_SIZE = { min: 10, max: 20 };
const HISTORY_DAYS = 182; // ~6 months
const CANCEL_RATE = 0.04;
const DELIVERY_MINUTES = { min: 20, max: 60 };
const PRICE_INCREASE_DAYS_AGO = 90; // menus got pricier 3 months ago
const UNAVAILABLE_ITEM_RATE = 0.08; // dishes taken off the menu
const NO_TIP_RATE = 0.2;
const TIP_PERCENT_WEIGHTS = [[0.1, 2], [0.15, 4], [0.18, 3], [0.2, 3], [0.25, 1]];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NOW = Date.now();

faker.seed(SEED);

// ---------------------------------------------------------------------
// Reference data: restaurant names and dishes per cuisine.
// Dish tuple: [name, category, base price in dollars].
// Base prices are for a price_tier 2 restaurant and scale with tier.
// ---------------------------------------------------------------------
const CUISINES = {
  Italian: {
    names: ['Trattoria Bella', "Nonna Rosa's", 'Forno Rosso', 'Osteria Verde'],
    dishes: [
      ['Bruschetta', 'Appetizer', 8],
      ['Burrata', 'Appetizer', 13],
      ['Fried Calamari', 'Appetizer', 12],
      ['Garlic Knots', 'Appetizer', 6],
      ['Caesar Salad', 'Salad', 10],
      ['Caprese Salad', 'Salad', 11],
      ['Margherita Pizza', 'Pizza', 14],
      ['Pepperoni Pizza', 'Pizza', 16],
      ['Quattro Formaggi Pizza', 'Pizza', 17],
      ['Spaghetti Carbonara', 'Pasta', 17],
      ['Fettuccine Alfredo', 'Pasta', 16],
      ['Penne alla Vodka', 'Pasta', 16],
      ['Lasagna Bolognese', 'Pasta', 19],
      ['Gnocchi al Pesto', 'Pasta', 17],
      ['Chicken Parmigiana', 'Main', 21],
      ['Eggplant Parmigiana', 'Main', 18],
      ['Osso Buco', 'Main', 32],
      ['Tiramisu', 'Dessert', 9],
      ['Cannoli', 'Dessert', 7],
      ['San Pellegrino', 'Drink', 3],
    ],
  },
  Mexican: {
    names: ['Taquería El Sol', 'Casa Jalisco', 'La Cantina Roja', 'Burrito Barn'],
    dishes: [
      ['Chips & Guacamole', 'Appetizer', 9],
      ['Queso Fundido', 'Appetizer', 10],
      ['Elote', 'Appetizer', 6],
      ['Chicken Tortilla Soup', 'Soup', 8],
      ['Carne Asada Tacos', 'Tacos', 13],
      ['Al Pastor Tacos', 'Tacos', 12],
      ['Baja Fish Tacos', 'Tacos', 14],
      ['Carnitas Tacos', 'Tacos', 12],
      ['Chicken Burrito', 'Burritos', 12],
      ['Steak Burrito', 'Burritos', 14],
      ['Veggie Burrito Bowl', 'Bowls', 11],
      ['Chicken Enchiladas Verdes', 'Main', 15],
      ['Beef Quesadilla', 'Main', 12],
      ['Chile Relleno', 'Main', 14],
      ['Chicken Mole', 'Main', 18],
      ['Steak Fajitas', 'Main', 22],
      ['Churros', 'Dessert', 6],
      ['Tres Leches Cake', 'Dessert', 7],
      ['Horchata', 'Drink', 4],
      ['Mexican Coke', 'Drink', 3.5],
    ],
  },
  Japanese: {
    names: ['Sakura Sushi', 'Ramen Ichiban', 'Koi Izakaya', 'Umami House'],
    dishes: [
      ['Edamame', 'Appetizer', 5],
      ['Gyoza', 'Appetizer', 8],
      ['Chicken Karaage', 'Appetizer', 10],
      ['Miso Soup', 'Soup', 4],
      ['Seaweed Salad', 'Salad', 6],
      ['Salmon Nigiri (2 pc)', 'Sushi', 7],
      ['Tuna Nigiri (2 pc)', 'Sushi', 8],
      ['California Roll', 'Sushi', 9],
      ['Spicy Tuna Roll', 'Sushi', 11],
      ['Dragon Roll', 'Sushi', 15],
      ['Rainbow Roll', 'Sushi', 16],
      ['Tonkotsu Ramen', 'Ramen', 16],
      ['Shoyu Ramen', 'Ramen', 15],
      ['Spicy Miso Ramen', 'Ramen', 16],
      ['Chicken Teriyaki', 'Main', 17],
      ['Beef Udon', 'Noodles', 15],
      ['Katsu Curry', 'Main', 16],
      ['Mochi Ice Cream (3 pc)', 'Dessert', 6],
      ['Matcha Cheesecake', 'Dessert', 8],
      ['Ramune', 'Drink', 3.5],
    ],
  },
  Indian: {
    names: ['Tandoori Nights', 'Saffron Spice', 'Bombay Bistro', 'Curry Leaf'],
    dishes: [
      ['Samosas (2 pc)', 'Appetizer', 7],
      ['Onion Bhaji', 'Appetizer', 7],
      ['Paneer Tikka', 'Appetizer', 12],
      ['Mulligatawny Soup', 'Soup', 7],
      ['Chicken Tikka Masala', 'Curry', 18],
      ['Butter Chicken', 'Curry', 18],
      ['Lamb Rogan Josh', 'Curry', 21],
      ['Chana Masala', 'Curry', 14],
      ['Palak Paneer', 'Curry', 15],
      ['Dal Makhani', 'Curry', 13],
      ['Chicken Vindaloo', 'Curry', 18],
      ['Chicken Biryani', 'Rice', 18],
      ['Vegetable Biryani', 'Rice', 15],
      ['Tandoori Chicken', 'Tandoor', 19],
      ['Garlic Naan', 'Bread', 4],
      ['Plain Naan', 'Bread', 3],
      ['Basmati Rice', 'Side', 4],
      ['Gulab Jamun', 'Dessert', 6],
      ['Mango Lassi', 'Drink', 5],
      ['Masala Chai', 'Drink', 4],
    ],
  },
  Thai: {
    names: ['Bangkok Garden', 'Thai Basil', 'Siam Orchid', 'Lemongrass Kitchen'],
    dishes: [
      ['Chicken Satay', 'Appetizer', 10],
      ['Fresh Spring Rolls', 'Appetizer', 8],
      ['Thai Fish Cakes', 'Appetizer', 9],
      ['Tom Yum Soup', 'Soup', 8],
      ['Tom Kha Gai', 'Soup', 9],
      ['Papaya Salad', 'Salad', 10],
      ['Larb Gai', 'Salad', 12],
      ['Pad Thai', 'Noodles', 15],
      ['Pad See Ew', 'Noodles', 15],
      ['Drunken Noodles', 'Noodles', 15],
      ['Khao Soi', 'Noodles', 16],
      ['Green Curry', 'Curry', 16],
      ['Red Curry', 'Curry', 16],
      ['Massaman Curry', 'Curry', 17],
      ['Panang Curry', 'Curry', 16],
      ['Basil Chicken (Pad Kra Pao)', 'Main', 15],
      ['Pineapple Fried Rice', 'Rice', 15],
      ['Mango Sticky Rice', 'Dessert', 8],
      ['Thai Iced Tea', 'Drink', 5],
      ['Coconut Water', 'Drink', 4],
    ],
  },
  American: {
    names: ['The Burger Joint', 'Main Street Diner', 'Smokestack BBQ', 'Liberty Grill'],
    dishes: [
      ['Buffalo Wings', 'Appetizer', 13],
      ['Mozzarella Sticks', 'Appetizer', 9],
      ['Loaded Nachos', 'Appetizer', 12],
      ['Clam Chowder', 'Soup', 8],
      ['Cobb Salad', 'Salad', 14],
      ['Classic Cheeseburger', 'Burgers', 14],
      ['Bacon BBQ Burger', 'Burgers', 16],
      ['Mushroom Swiss Burger', 'Burgers', 15],
      ['Veggie Burger', 'Burgers', 14],
      ['Fried Chicken Sandwich', 'Sandwiches', 14],
      ['Philly Cheesesteak', 'Sandwiches', 15],
      ['BLT', 'Sandwiches', 11],
      ['Mac & Cheese', 'Main', 12],
      ['BBQ Pulled Pork Plate', 'Main', 18],
      ['Chicken Tenders', 'Main', 13],
      ['French Fries', 'Side', 5],
      ['Onion Rings', 'Side', 6],
      ['Apple Pie', 'Dessert', 7],
      ['Chocolate Milkshake', 'Drink', 7],
      ['Fountain Soda', 'Drink', 3],
    ],
  },
};

const TIER_PRICE_MULTIPLIER = { 1: 0.8, 2: 1.0, 3: 1.3, 4: 1.7 };
const TIER_POPULARITY = { 1: 1.3, 2: 1.2, 3: 0.9, 4: 0.6 };

// Relative order volume by hour of day (lunch and dinner peaks).
const HOUR_WEIGHTS = [
  0.2, 0.1, 0.05, 0.02, 0.02, 0.05, 0.2, 0.5, 0.8, 0.9, 1.2, 3.5,
  5, 3.5, 1.5, 1.2, 1.8, 4, 6, 5.5, 3.5, 2, 1.2, 0.6,
];
// Relative order volume by weekday, Sunday = 0.
const WEEKDAY_WEIGHTS = [1.25, 1, 1, 1, 1.05, 1.3, 1.4];

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
const pick = (arr) => faker.helpers.arrayElement(arr);
const randInt = (min, max) => faker.number.int({ min, max });
const chance = (p) => faker.datatype.boolean({ probability: p });
const weighted = (pairs) =>
  faker.helpers.weightedArrayElement(pairs.map(([value, weight]) => ({ value, weight })));
const daysAgo = (min, max) => new Date(NOW - randInt(min * DAY, max * DAY));
const centsToString = (cents) => (cents / 100).toFixed(2);

// Turn a dollar amount into a menu-style price ending in .49 or .99.
const toMenuCents = (dollars) => Math.max(199, Math.round(dollars * 2) * 50 - 1);

// Price before the menu increase: $1 less for $10+ items, 50¢ less otherwise.
const previousPriceCents = (cents) => (cents >= 1000 ? cents - 100 : cents - 50);

const slug = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Everything is in Atlanta, matching the delivery_events coordinates
// generated by scripts/seed-mongo.js.
const ATLANTA_ZIPS = ['30303', '30305', '30306', '30307', '30308', '30309', '30310',
  '30312', '30313', '30316', '30318', '30324'];
const address = () =>
  `${faker.location.streetAddress({ useFullAddress: chance(0.3) })}, Atlanta, GA ${pick(ATLANTA_ZIPS)}`;
const phone = () => faker.phone.number({ style: 'national' });

const usedEmails = new Set();
function uniqueEmail(email) {
  const [local, domain] = email.toLowerCase().split('@');
  let candidate = `${local}@${domain}`;
  for (let n = 2; usedEmails.has(candidate); n++) candidate = `${local}${n}@${domain}`;
  usedEmails.add(candidate);
  return candidate;
}

// A historical order time: within the last HISTORY_DAYS, weighted toward
// recent weeks (the business is growing), weekends, and meal times. Kept at
// least 2 hours in the past so every delivered_at is also in the past.
function historicalPlacedAt() {
  const maxWeekday = Math.max(...WEEKDAY_WEIGHTS);
  for (;;) {
    const ago = randInt(0, HISTORY_DAYS - 1);
    const day = new Date(NOW - ago * DAY);
    const growth = 0.6 + 0.4 * (1 - ago / HISTORY_DAYS);
    const acceptance = (growth * WEEKDAY_WEIGHTS[day.getDay()]) / maxWeekday;
    if (faker.number.float({ min: 0, max: 1 }) > acceptance) continue;

    const hour = weighted(HOUR_WEIGHTS.map((w, h) => [h, w]));
    day.setHours(hour, randInt(0, 59), randInt(0, 59), 0);
    if (day.getTime() <= NOW - 2 * HOUR) return day;
  }
}

// ---------------------------------------------------------------------
// Data generation (pure: no database access)
// ---------------------------------------------------------------------
// Exported so scripts/seed-mongo.js --dry-run can build the same data
// without a database. Call at most once per process (it uses the seeded
// faker sequence and a shared set of used emails).
export function generate() {
  // Restaurants: 15 across the 6 cuisines (3,3,3,2,2,2 in random order).
  const cuisineNames = faker.helpers.shuffle(Object.keys(CUISINES));
  const perCuisine = cuisineNames.map((_, i) => (i < NUM_RESTAURANTS % cuisineNames.length ? 1 : 0)
    + Math.floor(NUM_RESTAURANTS / cuisineNames.length));

  const restaurants = [];
  cuisineNames.forEach((cuisine, i) => {
    const names = faker.helpers.arrayElements(CUISINES[cuisine].names, perCuisine[i]);
    for (const name of names) {
      const price_tier = weighted([[1, 3], [2, 5], [3, 3], [4, 1]]);
      restaurants.push({
        restaurant_id: restaurants.length + 1,
        name,
        cuisine,
        address: address(),
        price_tier,
        is_open: true,
        popularity: faker.number.float({ min: 0.5, max: 2 }) * TIER_POPULARITY[price_tier],
      });
    }
  });
  for (const r of faker.helpers.arrayElements(restaurants, NUM_CLOSED_RESTAURANTS)) r.is_open = false;

  // One manager per restaurant.
  const managers = restaurants.map((r, i) => {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    return {
      manager_id: i + 1,
      restaurant_id: r.restaurant_id,
      name: `${firstName} ${lastName}`,
      email: uniqueEmail(`${slug(firstName)}.${slug(lastName)}@${slug(r.name)}.com`),
    };
  });

  // 10-20 menu items per restaurant, priced for its tier.
  const menuItems = [];
  for (const r of restaurants) {
    const dishes = faker.helpers.arrayElements(CUISINES[r.cuisine].dishes, MENU_SIZE);
    r.menu = dishes.map(([name, category, basePrice]) => {
      const jitter = faker.number.float({ min: 0.9, max: 1.1 });
      const item = {
        menu_item_id: menuItems.length + 1,
        restaurant_id: r.restaurant_id,
        name,
        category,
        priceCents: toMenuCents(basePrice * TIER_PRICE_MULTIPLIER[r.price_tier] * jitter),
        is_available: !chance(UNAVAILABLE_ITEM_RATE),
      };
      menuItems.push(item);
      return item;
    });
    // Every restaurant keeps at least 5 dishes on its current menu.
    const available = r.menu.filter((m) => m.is_available);
    for (const m of r.menu) if (available.length < 5 && !m.is_available) {
      m.is_available = true;
      available.push(m);
    }
  }

  // Drivers: a few have left (inactive) and only appear on older orders.
  const drivers = Array.from({ length: NUM_DRIVERS }, (_, i) => ({
    driver_id: i + 1,
    name: faker.person.fullName(),
    vehicle_type: weighted([['car', 60], ['scooter', 25], ['bike', 15]]),
    phone: phone(),
    is_active: i >= NUM_INACTIVE_DRIVERS,
    leftAt: i < NUM_INACTIVE_DRIVERS ? NOW - randInt(30, 90) * DAY : Infinity,
  }));

  // Customers, with a skewed "how often they order" weight: a few regulars,
  // many occasional customers.
  const customers = Array.from({ length: NUM_CUSTOMERS }, (_, i) => {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    return {
      customer_id: i + 1,
      name: `${firstName} ${lastName}`,
      email: uniqueEmail(faker.internet.email({ firstName, lastName })),
      phone: chance(0.9) ? phone() : null,
      address: address(),
      created_at: daysAgo(HISTORY_DAYS + 5, 730),
      orderWeight: 0.2 + 3 * faker.number.float({ min: 0, max: 1 }) ** 3,
    };
  });

  const customerPairs = customers.map((c) => [c, c.orderWeight]);
  const restaurantPairs = restaurants.map((r) => [r, r.popularity]);
  const openRestaurantPairs = restaurantPairs.filter(([r]) => r.is_open);

  // Orders: mostly delivered history, some cancelled, plus a handful of
  // live orders from the last hour so the manager queue isn't empty.
  const orders = [];
  for (let n = 0; n < NUM_ORDERS; n++) {
    const live = n < NUM_LIVE_ORDERS;
    const customer = weighted(customerPairs);
    const restaurant = weighted(live ? openRestaurantPairs : restaurantPairs);
    const placedAt = live ? new Date(NOW - randInt(2, 55) * MINUTE) : historicalPlacedAt();
    const ageMinutes = (NOW - placedAt.getTime()) / MINUTE;

    let status;
    if (live) status = ageMinutes < 10 ? 'placed' : ageMinutes < 25 ? 'preparing' : 'out_for_delivery';
    else status = chance(CANCEL_RATE) ? 'cancelled' : 'delivered';

    const deliveredAt = status === 'delivered'
      ? new Date(placedAt.getTime() + randInt(DELIVERY_MINUTES.min * 60, DELIVERY_MINUTES.max * 60) * 1000)
      : null;

    let driverId = null;
    if (status === 'delivered' || status === 'out_for_delivery') {
      driverId = pick(drivers.filter((d) => d.leftAt > placedAt.getTime())).driver_id;
    }

    // Line items: 1-5 distinct dishes from this restaurant. Recent orders
    // only use dishes still on the menu; older ones may include dishes that
    // were removed since.
    const recent = ageMinutes < 30 * 24 * 60;
    const pool = recent ? restaurant.menu.filter((m) => m.is_available) : restaurant.menu;
    const lineCount = Math.min(pool.length, weighted([[1, 25], [2, 35], [3, 22], [4, 12], [5, 6]]));
    const beforeIncrease = ageMinutes > PRICE_INCREASE_DAYS_AGO * 24 * 60;
    const items = faker.helpers.arrayElements(pool, lineCount).map((m) => ({
      menu_item_id: m.menu_item_id,
      quantity: weighted([[1, 70], [2, 22], [3, 8]]),
      unitCents: beforeIncrease ? previousPriceCents(m.priceCents) : m.priceCents,
    }));

    // Tip is chosen at checkout as a percentage of the subtotal; cancelled
    // orders are refunded, so they carry no tip.
    const subtotalCents = items.reduce((sum, it) => sum + it.quantity * it.unitCents, 0);
    const tipCents = status === 'cancelled' || chance(NO_TIP_RATE)
      ? 0
      : Math.round(subtotalCents * weighted(TIP_PERCENT_WEIGHTS));

    orders.push({
      customer_id: customer.customer_id,
      restaurant_id: restaurant.restaurant_id,
      driver_id: driverId,
      status,
      subtotalCents,
      deliveryFeeCents: pick([199, 299, 399]) + (restaurant.price_tier >= 3 ? 100 : 0),
      tipCents,
      placed_at: placedAt,
      delivered_at: deliveredAt,
      items,
    });
  }

  // Number orders in time order, so order_id increases with placed_at.
  orders.sort((a, b) => a.placed_at - b.placed_at);
  orders.forEach((o, i) => { o.order_id = i + 1; });

  const orderItems = orders.flatMap((o) => o.items.map((it) => ({ order_id: o.order_id, ...it })));

  return { restaurants, managers, menuItems, drivers, customers, orders, orderItems };
}

// Checks the generated data against the rules the database will enforce
// (and the ones it can't, like subtotal). Throws on the first problem.
function validate({ orders, orderItems }) {
  const itemTotals = new Map();
  for (const it of orderItems) {
    itemTotals.set(it.order_id, (itemTotals.get(it.order_id) ?? 0) + it.quantity * it.unitCents);
  }
  for (const o of orders) {
    if (o.subtotalCents !== itemTotals.get(o.order_id)) {
      throw new Error(`order ${o.order_id}: subtotal does not match its items`);
    }
    if (o.items.length < 1 || o.items.length > 5) {
      throw new Error(`order ${o.order_id}: has ${o.items.length} items`);
    }
    if ((o.status === 'delivered') !== (o.delivered_at !== null)) {
      throw new Error(`order ${o.order_id}: delivered_at does not match status`);
    }
    if (o.delivered_at) {
      const minutes = (o.delivered_at - o.placed_at) / MINUTE;
      if (minutes < DELIVERY_MINUTES.min || minutes > DELIVERY_MINUTES.max || o.delivered_at > NOW) {
        throw new Error(`order ${o.order_id}: delivery took ${minutes} minutes`);
      }
    }
  }
}

// ---------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------

// Turns row objects into one array per column, in the given column order,
// matching the $1..$n unnest() parameters of the bulk INSERT queries.
const columns = (rows, keys) => keys.map((k) => rows.map((r) => r[k]));

export function connectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = process.env;
  if (!POSTGRES_USER || !POSTGRES_PASSWORD || !POSTGRES_DB) {
    throw new Error('No database settings found. Copy .env.example to .env (or set DATABASE_URL).');
  }
  const host = process.env.POSTGRES_HOST ?? 'localhost';
  const port = process.env.POSTGRES_PORT ?? '5432';
  return `postgres://${encodeURIComponent(POSTGRES_USER)}:${encodeURIComponent(POSTGRES_PASSWORD)}`
    + `@${host}:${port}/${encodeURIComponent(POSTGRES_DB)}`;
}

async function writeToDatabase(data) {
  const client = new pg.Client({ connectionString: connectionString() });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(Q.TRUNCATE_ALL);

    await client.query(Q.INSERT_CUSTOMERS, columns(data.customers,
      ['customer_id', 'name', 'email', 'phone', 'address', 'created_at']));
    await client.query(Q.INSERT_RESTAURANTS, columns(data.restaurants,
      ['restaurant_id', 'name', 'cuisine', 'address', 'price_tier', 'is_open']));
    await client.query(Q.INSERT_MANAGERS, columns(data.managers,
      ['manager_id', 'restaurant_id', 'name', 'email']));
    await client.query(Q.INSERT_MENU_ITEMS, columns(
      data.menuItems.map((m) => ({ ...m, price: centsToString(m.priceCents) })),
      ['menu_item_id', 'restaurant_id', 'name', 'category', 'price', 'is_available']));
    await client.query(Q.INSERT_DRIVERS, columns(data.drivers,
      ['driver_id', 'name', 'vehicle_type', 'phone', 'is_active']));
    await client.query(Q.INSERT_ORDERS, columns(
      data.orders.map((o) => ({
        ...o,
        subtotal: centsToString(o.subtotalCents),
        delivery_fee: centsToString(o.deliveryFeeCents),
        tip: centsToString(o.tipCents),
      })),
      ['order_id', 'customer_id', 'restaurant_id', 'driver_id', 'status',
        'placed_at', 'delivered_at', 'subtotal', 'delivery_fee', 'tip']));
    await client.query(Q.INSERT_ORDER_ITEMS, columns(
      data.orderItems.map((it) => ({ ...it, unit_price: centsToString(it.unitCents) })),
      ['order_id', 'menu_item_id', 'quantity', 'unit_price']));

    await client.query(Q.SYNC_SEQUENCES);

    const mismatches = await client.query(Q.FIND_SUBTOTAL_MISMATCHES);
    if (mismatches.rowCount > 0) {
      throw new Error(`${mismatches.rowCount} orders have a subtotal that doesn't match their items`);
    }

    await client.query('COMMIT');

    const counts = (await client.query(Q.COUNT_ALL_TABLES)).rows[0];
    const byStatus = (await client.query(Q.COUNT_ORDERS_BY_STATUS)).rows;
    return { counts, byStatus };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

// ---------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------
function summarize(data) {
  const byStatus = {};
  for (const o of data.orders) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
  return {
    counts: {
      customers: data.customers.length,
      restaurants: data.restaurants.length,
      managers: data.managers.length,
      menu_items: data.menuItems.length,
      drivers: data.drivers.length,
      orders: data.orders.length,
      order_items: data.orderItems.length,
    },
    byStatus: Object.entries(byStatus)
      .map(([status, orders]) => ({ status, orders }))
      .sort((a, b) => b.orders - a.orders),
  };
}

// Run only when executed directly, not when imported by seed-mongo.js.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const data = generate();
    validate(data);

    const result = DRY_RUN ? summarize(data) : await writeToDatabase(data);

    console.log(DRY_RUN ? `Dry run (seed ${SEED}): nothing written.` : `Seeded PostgreSQL (seed ${SEED}).`);
    console.table(result.counts);
    console.table(result.byStatus);
    console.log('All order subtotals match their line items.');
  } catch (err) {
    console.error(`seed:sql failed: ${err.message}`);
    process.exitCode = 1;
  }
}
