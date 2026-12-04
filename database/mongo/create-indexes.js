// QuickBite — MongoDB indexes.
// Requirement (NoSQL): "Collections, seed data, index".
// The first two are the design doc's indexes; the last two support the
// review endpoints (one review per order, text search).
//
// This is a mongosh script, not a Node module. database/mongo is mounted
// as the mongo container's /docker-entrypoint-initdb.d, so MongoDB runs it
// with mongosh on the container's first start. Run it again any time, in
// particular after `npm run seed:mongo`, which drops both collections and
// with them their indexes:
//
//   npm run mongo:indexes
//
// createIndex() is idempotent: re-creating an index with the same keys
// and options does nothing.

// ---------------------------------------------------------------------
// reviews: { restaurantId: 1, createdAt: -1 }
//
// Supports access pattern 1, "newest reviews for a restaurant, paginated":
//   db.reviews.find({ restaurantId }).sort({ createdAt: -1 }).skip(n).limit(10)
// and access pattern 2 (rating distribution, avg rating, top tags per
// restaurant), whose aggregation pipeline starts with $match on restaurantId.
//
// Key order: restaurantId comes first because the query filters on it with
// equality; all of one restaurant's entries are then contiguous in the index.
// createdAt comes second, descending, so within that range entries are
// already newest-first: MongoDB walks the index in order and stops after
// `limit` entries, with no in-memory SORT stage. Reversing the keys would
// make the index useless for the restaurant filter.
// ---------------------------------------------------------------------
db.reviews.createIndex(
  { restaurantId: 1, createdAt: -1 },
  { name: 'restaurantId_1_createdAt_-1' },
);

// ---------------------------------------------------------------------
// delivery_events: { orderId: 1, timestamp: 1 }
//
// Supports access pattern 3, "tracking timeline for an order":
//   db.delivery_events.find({ orderId }).sort({ timestamp: 1 })
//
// Key order: orderId first (equality filter: one order's events are
// contiguous), then timestamp ascending so the timeline comes back in the
// order the events happened, oldest first, without a sort step.
// ---------------------------------------------------------------------
db.delivery_events.createIndex(
  { orderId: 1, timestamp: 1 },
  { name: 'orderId_1_timestamp_1' },
);

// ---------------------------------------------------------------------
// Additions beyond the design doc's two indexes.
// ---------------------------------------------------------------------

// reviews: { orderId: 1 } UNIQUE — "one review per order".
// POST /api/reviews checks for an existing review first, but two requests
// arriving together could both pass that check; the unique index makes
// MongoDB reject the second insert (duplicate key, returned as 409).
// It also makes the "already reviewed?" lookup an index read.
db.reviews.createIndex(
  { orderId: 1 },
  { name: 'orderId_1_unique', unique: true },
);

// reviews: text index on title, body and tags — GET /api/reviews/search?q=.
// A collection can have only one text index. Weights rank title matches
// above tag matches above body matches.
db.reviews.createIndex(
  { title: 'text', body: 'text', tags: 'text' },
  { name: 'reviews_text', weights: { title: 5, tags: 3, body: 1 } },
);

// Show the result.
for (const name of ['reviews', 'delivery_events']) {
  const keys = db.getCollection(name).getIndexes().map((ix) => JSON.stringify(ix.key));
  print(`${name}: ${keys.join(', ')}`);
}
