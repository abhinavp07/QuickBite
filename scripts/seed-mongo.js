// Seeds MongoDB with QuickBite reviews and delivery tracking events.
//
//   npm run seed:mongo                 # needs PostgreSQL seeded first (npm run seed:sql)
//   npm run seed:mongo -- --dry-run    # no databases needed: rebuilds the SQL seed data
//                                      # in memory and generates documents from it
//
// Every document points at a real order: the script reads the orders from
// PostgreSQL and builds
//   reviews          ~20,000 docs, one per reviewed delivered order
//   delivery_events  a tracking timeline for every order: the full sequence for
//                    delivered orders, a partial one for orders still in progress,
//                    and placed + cancelled for cancelled orders
// Event timestamps line up with orders.placed_at / delivered_at.
//
// Idempotent: drops both collections and recreates them. It deliberately creates
// NO indexes (only MongoDB's automatic _id index), so the index script can show
// explain() before and after. Re-run the index script after every reseed.
//
// Connects with MONGO_URL, or builds a URL from MONGO_* in .env.

import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { MongoClient } from 'mongodb';
import { faker } from '@faker-js/faker';
import * as Q from '../backend/src/queries/seed.js';
import { generate as generateSqlData, connectionString as pgConnectionString } from './seed-sql.js';

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------
const SEED = Number(process.env.SEED ?? 42);
const DRY_RUN = process.argv.includes('--dry-run');

const TARGET_REVIEWS = 20000;
const BATCH_SIZE = 5000;
const PHOTO_RATE = 0.2;
const DISH_RATINGS_RATE = 0.4;
const PING_EVERY_MINUTES = 3; // driver location ping interval while driving
const FAST_DELIVERY_MINUTES = 30;
const SLOW_DELIVERY_MINUTES = 50;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = Date.now();

// Midtown Atlanta, [longitude, latitude] as GeoJSON expects.
const CITY_CENTER = [-84.388, 33.776];
const RESTAURANT_SPREAD_DEG = 0.03; // restaurants cluster near the center
const CUSTOMER_SPREAD_DEG = 0.08; // customers live further out

// Fixed tag vocabulary (12 tags).
const POSITIVE_TAGS = ['hot-food', 'good-portions', 'great-value', 'friendly-driver',
  'well-packaged', 'authentic', 'would-order-again'];
const NEGATIVE_TAGS = ['cold-food', 'small-portions', 'missing-item'];
const FAST_TAG = 'fast-delivery';
const SLOW_TAG = 'slow-delivery';

const CANCEL_REASONS = ['customer_changed_mind', 'restaurant_too_busy', 'item_unavailable',
  'payment_issue'];

// ---------------------------------------------------------------------
// Review text, by star rating. Functions receive the featured dish and cuisine.
// ---------------------------------------------------------------------
const TITLES = {
  5: [(d) => `Amazing ${d}`, (d) => `Perfect ${d}`, () => 'Best in town', () => 'Will order again'],
  4: [(d) => `Great ${d}`, () => 'Really good', () => 'Solid choice', (d, c) => `Good ${c} food`],
  3: [() => 'Decent', (d) => `${d} was okay`, () => 'Hit or miss', () => 'Average'],
  2: [() => 'Disappointing', (d) => `${d} was bland`, () => 'Expected better'],
  1: [() => 'Never again', () => 'Terrible experience', (d) => `Avoid the ${d}`],
};
const FOOD_SENTENCES = {
  5: [(d) => `The ${d} was incredible.`, (d, c) => `Best ${c} food I've had in a while.`,
    (d) => `Every bite of the ${d} was perfect.`],
  4: [(d) => `The ${d} was really tasty.`, () => 'Food was fresh and well seasoned.',
    (d) => `Enjoyed the ${d}, would get it again.`],
  3: [(d) => `The ${d} was fine, nothing special.`, () => 'Food was okay but a bit inconsistent.',
    () => 'Portions were smaller than I expected.'],
  2: [(d) => `The ${d} was bland.`, () => 'Food was underseasoned and a little greasy.',
    () => 'Part of my order was wrong.'],
  1: [(d) => `The ${d} was inedible.`, () => 'My order was missing items.',
    () => 'Everything was cold and soggy.'],
};
const DELIVERY_SENTENCES = {
  fast: ['Arrived hot and quicker than expected.', 'Delivery was super fast.',
    'Driver was quick and friendly.'],
  normal: ['Delivery took about as long as quoted.', 'Arrived on time.', ''],
  slow: ['Delivery took forever.', 'Food was lukewarm by the time it arrived.',
    'Took way longer than the estimate.'],
};
const CLOSING_SENTENCES = {
  5: ['Highly recommend!', "Can't wait to order again.", ''],
  4: ['Would order again.', 'Recommended.', ''],
  3: ['Might try something else next time.', ''],
  2: ['Probably won\'t order again.', ''],
  1: ['Do not recommend.', 'Asked for a refund.'],
};

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
const pick = (arr) => faker.helpers.arrayElement(arr);
const randInt = (min, max) => faker.number.int({ min, max });
const randFloat = (min, max) => faker.number.float({ min, max });
const chance = (p) => faker.datatype.boolean({ probability: p });
const weighted = (pairs) =>
  faker.helpers.weightedArrayElement(pairs.map(([value, weight]) => ({ value, weight })));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round5 = (x) => Math.round(x * 1e5) / 1e5;

const geoPoint = ([lng, lat]) => ({ type: 'Point', coordinates: [round5(lng), round5(lat)] });

// A fixed random location per restaurant / customer, created on first use.
function locator(spread) {
  const cache = new Map();
  return (id) => {
    if (!cache.has(id)) {
      cache.set(id, [
        CITY_CENTER[0] + randFloat(-spread, spread),
        CITY_CENTER[1] + randFloat(-spread, spread),
      ]);
    }
    return cache.get(id);
  };
}
const restaurantLocation = locator(RESTAURANT_SPREAD_DEG);
const customerLocation = locator(CUSTOMER_SPREAD_DEG);

// A point a fraction of the way from `from` to `to`, with a little GPS wobble.
function alongRoute(from, to, fraction) {
  return [
    from[0] + (to[0] - from[0]) * fraction + randFloat(-0.002, 0.002),
    from[1] + (to[1] - from[1]) * fraction + randFloat(-0.002, 0.002),
  ];
}

// Approximately normal noise with mean 0 (sum of uniforms).
const noise = (scale) => (randFloat(-1, 1) + randFloat(-1, 1) + randFloat(-1, 1)) * scale;

// ---------------------------------------------------------------------
// delivery_events
// Fields differ by event type; driverId and location appear once a
// driver has the order.
// ---------------------------------------------------------------------
function deliveryEvents(o) {
  const placed = o.placed_at.getTime();
  const restaurantPt = restaurantLocation(o.restaurant_id);
  const customerPt = customerLocation(o.customer_id);
  const events = [{
    orderId: o.order_id,
    type: 'ORDER_PLACED',
    restaurantId: o.restaurant_id,
    customerId: o.customer_id,
    itemCount: o.items.length,
    timestamp: new Date(placed),
  }];

  if (o.status === 'placed') return events;

  if (o.status === 'cancelled') {
    events.push({
      orderId: o.order_id,
      type: 'CANCELLED',
      cancelledBy: weighted([['customer', 60], ['restaurant', 40]]),
      reason: pick(CANCEL_REASONS),
      timestamp: new Date(Math.min(NOW, placed + randInt(2, 15) * MINUTE)),
    });
    return events;
  }

  const prepMinutes = randInt(10, 25);
  events.push({
    orderId: o.order_id,
    type: 'PREPARING',
    estimatedPrepMinutes: prepMinutes,
    timestamp: new Date(placed + randInt(30, 180) * 1000),
  });

  if (o.status === 'preparing') return events;

  // Pickup and drive. Delivered orders end exactly at delivered_at;
  // out_for_delivery orders are still driving at NOW.
  let pickedUp;
  let end;
  let tripEstimateMs;
  if (o.status === 'delivered') {
    end = o.delivered_at.getTime();
    pickedUp = placed + (end - placed) * randFloat(0.45, 0.6);
    tripEstimateMs = end - pickedUp;
  } else { // out_for_delivery
    end = NOW;
    const latestPickup = Math.max(placed + 5 * MINUTE, NOW - 2 * MINUTE);
    pickedUp = Math.min(latestPickup, placed + randInt(15, 30) * MINUTE);
    tripEstimateMs = randInt(15, 25) * MINUTE;
  }

  events.push({
    orderId: o.order_id,
    driverId: o.driver_id,
    type: 'PICKED_UP',
    location: geoPoint(restaurantPt),
    timestamp: new Date(pickedUp),
  });

  const driveMs = end - pickedUp;
  const pings = clamp(Math.round(driveMs / (PING_EVERY_MINUTES * MINUTE)), 2, 12);
  const step = driveMs / (pings + 1);
  for (let i = 1; i <= pings; i++) {
    const at = pickedUp + step * i + randFloat(-0.2, 0.2) * step;
    const fraction = Math.min(0.97, (at - pickedUp) / tripEstimateMs);
    events.push({
      orderId: o.order_id,
      driverId: o.driver_id,
      type: 'LOCATION_PING',
      location: geoPoint(alongRoute(restaurantPt, customerPt, fraction)),
      timestamp: new Date(at),
    });
  }

  if (o.status === 'delivered') {
    events.push({
      orderId: o.order_id,
      driverId: o.driver_id,
      type: 'DELIVERED',
      location: geoPoint(customerPt),
      dropoff: weighted([['handed_to_customer', 60], ['left_at_door', 40]]),
      timestamp: new Date(end),
    });
  }
  return events;
}

// ---------------------------------------------------------------------
// reviews
// ---------------------------------------------------------------------
const restaurantQuality = new Map(); // restaurant_id -> average star rating it earns
const qualityOf = (id) => {
  if (!restaurantQuality.has(id)) restaurantQuality.set(id, randFloat(3.4, 4.6));
  return restaurantQuality.get(id);
};

function review(o) {
  const minutes = (o.delivered_at - o.placed_at) / MINUTE;
  const speed = minutes < FAST_DELIVERY_MINUTES ? 'fast'
    : minutes > SLOW_DELIVERY_MINUTES ? 'slow' : 'normal';
  const speedEffect = { fast: 0.3, normal: 0, slow: -0.8 }[speed];
  // Mostly around the restaurant's quality, plus a few outright bad experiences
  // (real review sites see more 1-star reviews than a bell curve predicts).
  const rating = chance(0.03)
    ? 1
    : clamp(Math.round(qualityOf(o.restaurant_id) + speedEffect + noise(0.6)), 1, 5);

  const dish = pick(o.items).name;
  const sentences = [
    pick(FOOD_SENTENCES[rating])(dish, o.cuisine),
    pick(DELIVERY_SENTENCES[speed]),
    pick(CLOSING_SENTENCES[rating]),
  ].filter(Boolean);

  // Tags: positive for good reviews, negative for bad, a mix for 3 stars;
  // delivery-speed tags only when the delivery really was fast or slow.
  let tagPool;
  if (rating >= 4) tagPool = [...POSITIVE_TAGS, ...(speed === 'fast' ? [FAST_TAG] : [])];
  else if (rating <= 2) tagPool = [...NEGATIVE_TAGS, ...(speed === 'slow' ? [SLOW_TAG] : [])];
  else tagPool = [...POSITIVE_TAGS.slice(0, 3), ...NEGATIVE_TAGS, ...(speed === 'slow' ? [SLOW_TAG] : [])];
  const tagCount = weighted([[0, 15], [1, 30], [2, 35], [3, 20]]);
  const tags = faker.helpers.arrayElements(tagPool, Math.min(tagCount, tagPool.length));

  const deliveredAt = o.delivered_at.getTime();
  const createdAt = Math.min(NOW - MINUTE, deliveredAt + randInt(10 * MINUTE, 72 * HOUR));

  // Optional fields are left out entirely (not empty), so shapes vary.
  const doc = {
    restaurantId: o.restaurant_id,
    orderId: o.order_id,
    customerId: o.customer_id,
    customerName: o.customer_name, // copied; can go stale (see design doc)
    rating,
    title: pick(TITLES[rating])(dish, o.cuisine),
    body: sentences.join(' '),
  };
  if (tags.length) doc.tags = tags;
  if (chance(DISH_RATINGS_RATE)) {
    doc.dishRatings = faker.helpers.arrayElements(o.items, { min: 1, max: o.items.length })
      .map((it) => ({ menuItemId: it.menuItemId, name: it.name, rating: clamp(rating + randInt(-1, 1), 1, 5) }));
  }
  if (chance(PHOTO_RATE)) {
    doc.photos = Array.from({ length: randInt(1, 3) },
      (_, i) => `https://picsum.photos/seed/quickbite-${o.order_id}-${i}/800/600`);
  }
  doc.helpfulVotes = Math.floor(randFloat(0, 1) ** 4 * 40); // most 0, a few popular
  doc.createdAt = new Date(Math.max(deliveredAt, createdAt));
  return doc;
}

// ---------------------------------------------------------------------
// Loading orders
// Both sources return the same shape as GET_ORDERS_FOR_MONGO_SEED rows.
// ---------------------------------------------------------------------
async function ordersFromPostgres() {
  const client = new pg.Client({ connectionString: pgConnectionString() });
  await client.connect();
  try {
    const { rows } = await client.query(Q.GET_ORDERS_FOR_MONGO_SEED);
    return rows;
  } finally {
    await client.end();
  }
}

function ordersFromSqlSeed() {
  const data = generateSqlData();
  const customers = new Map(data.customers.map((c) => [c.customer_id, c]));
  const restaurants = new Map(data.restaurants.map((r) => [r.restaurant_id, r]));
  const menuItems = new Map(data.menuItems.map((m) => [m.menu_item_id, m]));
  return data.orders.map((o) => ({
    order_id: o.order_id,
    customer_id: o.customer_id,
    customer_name: customers.get(o.customer_id).name,
    restaurant_id: o.restaurant_id,
    cuisine: restaurants.get(o.restaurant_id).cuisine,
    driver_id: o.driver_id,
    status: o.status,
    placed_at: o.placed_at,
    delivered_at: o.delivered_at,
    items: o.items
      .map((it) => ({ menuItemId: it.menu_item_id, name: menuItems.get(it.menu_item_id).name }))
      .sort((a, b) => a.menuItemId - b.menuItemId),
  }));
}

// ---------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------
function mongoSettings() {
  const dbName = process.env.MONGO_DB ?? 'quickbite';
  if (process.env.MONGO_URL) return { url: process.env.MONGO_URL, dbName };
  const { MONGO_USER, MONGO_PASSWORD } = process.env;
  if (!MONGO_USER || !MONGO_PASSWORD) {
    throw new Error('No MongoDB settings found. Copy .env.example to .env (or set MONGO_URL).');
  }
  const host = process.env.MONGO_HOST ?? 'localhost';
  const port = process.env.MONGO_PORT ?? '27017';
  const url = `mongodb://${encodeURIComponent(MONGO_USER)}:${encodeURIComponent(MONGO_PASSWORD)}`
    + `@${host}:${port}/?authSource=admin`;
  return { url, dbName };
}

// Collects documents and inserts them in batches; in a dry run it only counts.
class BatchWriter {
  constructor(collection) {
    this.collection = collection;
    this.buffer = [];
    this.count = 0;
  }

  async add(doc) {
    this.count++;
    if (!this.collection) return;
    this.buffer.push(doc);
    if (this.buffer.length >= BATCH_SIZE) await this.flush();
  }

  async flush() {
    if (this.collection && this.buffer.length) {
      await this.collection.insertMany(this.buffer, { ordered: false });
      this.buffer = [];
    }
  }
}

// Drops and recreates a collection. No indexes besides the automatic _id.
async function freshCollection(db, name) {
  await db.collection(name).drop().catch((err) => {
    if (err.codeName !== 'NamespaceNotFound') throw err;
  });
  return db.createCollection(name);
}

// ---------------------------------------------------------------------
// Checks: event timelines line up with the SQL order times.
// ---------------------------------------------------------------------
function checkTimeline(o, events) {
  for (let i = 1; i < events.length; i++) {
    if (events[i].timestamp < events[i - 1].timestamp) {
      throw new Error(`order ${o.order_id}: events out of order`);
    }
  }
  if (events[0].timestamp.getTime() !== o.placed_at.getTime()) {
    throw new Error(`order ${o.order_id}: ORDER_PLACED does not match placed_at`);
  }
  const last = events.at(-1);
  if (o.status === 'delivered'
      && (last.type !== 'DELIVERED' || last.timestamp.getTime() !== o.delivered_at.getTime())) {
    throw new Error(`order ${o.order_id}: DELIVERED does not match delivered_at`);
  }
  if (last.timestamp.getTime() > NOW) throw new Error(`order ${o.order_id}: event in the future`);
}

// ---------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------
async function main() {
  const orders = DRY_RUN ? ordersFromSqlSeed() : await ordersFromPostgres();
  const delivered = orders.filter((o) => o.status === 'delivered');
  if (delivered.length === 0) {
    throw new Error('No delivered orders found in PostgreSQL. Run npm run seed:sql first.');
  }

  // Seed faker after loading orders, so the documents come out the same
  // whether the orders came from PostgreSQL or the in-memory dry run.
  faker.seed(SEED + 1);

  let client;
  let reviewsColl = null;
  let eventsColl = null;
  if (!DRY_RUN) {
    const { url, dbName } = mongoSettings();
    client = new MongoClient(url);
    await client.connect();
    const db = client.db(dbName);
    reviewsColl = await freshCollection(db, 'reviews');
    eventsColl = await freshCollection(db, 'delivery_events');
  }

  try {
    const stats = {
      reviewShapes: { photosOnly: 0, dishRatingsOnly: 0, both: 0, neither: 0 },
      ratings: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      eventTypes: {},
    };

    const events = new BatchWriter(eventsColl);
    for (const o of orders) {
      const timeline = deliveryEvents(o);
      checkTimeline(o, timeline);
      for (const e of timeline) {
        stats.eventTypes[e.type] = (stats.eventTypes[e.type] ?? 0) + 1;
        await events.add(e);
      }
    }
    await events.flush();

    const reviewed = faker.helpers.arrayElements(delivered, Math.min(TARGET_REVIEWS, delivered.length))
      .sort((a, b) => a.delivered_at - b.delivered_at); // insert in roughly time order
    const reviews = new BatchWriter(reviewsColl);
    let sample;
    for (const o of reviewed) {
      const doc = review(o);
      sample ??= doc.photos && doc.dishRatings && doc.tags ? doc : undefined;
      stats.ratings[doc.rating]++;
      const shape = doc.photos && doc.dishRatings ? 'both'
        : doc.photos ? 'photosOnly' : doc.dishRatings ? 'dishRatingsOnly' : 'neither';
      stats.reviewShapes[shape]++;
      await reviews.add(doc);
    }
    await reviews.flush();

    console.log(DRY_RUN
      ? `Dry run (seed ${SEED}): nothing written.`
      : `Seeded MongoDB (seed ${SEED}). No indexes created besides _id.`);
    console.log(`Orders read: ${orders.length} (${delivered.length} delivered)`);
    console.table({ reviews: reviews.count, delivery_events: events.count });
    console.log('Review shapes:');
    console.table(stats.reviewShapes);
    console.log('Star ratings:');
    console.table(stats.ratings);
    console.log('Delivery events by type:');
    console.table(stats.eventTypes);
    if (DRY_RUN && sample) console.log('Sample review:', JSON.stringify(sample, null, 2));
  } finally {
    await client?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (err) {
    console.error(`seed:mongo failed: ${err.message}`);
    process.exitCode = 1;
  }
}
