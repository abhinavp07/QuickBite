// Requirement (NoSQL): index script. Run with `npm run mongo:indexes` after seeding.

// Access patterns 1 and 2: a restaurant's reviews, newest first.
db.reviews.createIndex(
  { restaurantId: 1, createdAt: -1 },
  { name: 'restaurantId_1_createdAt_-1' },
);

// Access pattern 3: an order's tracking timeline.
db.delivery_events.createIndex(
  { orderId: 1, timestamp: 1 },
  { name: 'orderId_1_timestamp_1' },
);

// One review per order.
db.reviews.createIndex(
  { orderId: 1 },
  { name: 'orderId_1_unique', unique: true },
);

// Review text search.
db.reviews.createIndex(
  { title: 'text', body: 'text', tags: 'text' },
  { name: 'reviews_text', weights: { title: 5, tags: 3, body: 1 } },
);

for (const name of ['reviews', 'delivery_events']) {
  const keys = db.getCollection(name).getIndexes().map((ix) => JSON.stringify(ix.key));
  print(`${name}: ${keys.join(', ')}`);
}
