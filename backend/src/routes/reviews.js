// Reviews (MongoDB `reviews` collection; restaurants, orders and customers
// are validated in PostgreSQL first, since MongoDB can't enforce foreign keys).
//   GET  /api/restaurants/:id/reviews?page=&limit=   newest first   (access pattern 1)
//   GET  /api/restaurants/:id/review-insights        stars, avg, top tags (access pattern 2)
//   POST /api/reviews                                write a review (customer, delivered order, once)
//   GET  /api/reviews/search?q=&restaurantId=&limit= text search (optional feature)
//   GET  /api/reviews/tags                           the allowed tags, for the review form
//   GET  /api/orders/:id/review                      an order's review, or null
// The /api/restaurants/:id/... handlers are mounted by routes/restaurants.js,
// and /api/orders/:id/review by routes/orders.js.
import { Router } from 'express';
import { query } from '../db/postgres.js';
import { reviews } from '../db/mongo.js';
import { HttpError } from '../middleware/errors.js';
import * as M from '../queries/reviews.mongo.js';
import * as Q from '../queries/reviews.js';
import { GET_RESTAURANT_ID } from '../queries/menu-items.js';
import { REVIEW_TAGS } from '../domain/reviewTags.js';
import {
  requireId, optionalInt, optionalString, requireBody, bodyInt, bodyText,
} from '../utils/validate.js';

const router = Router();

const MAX_TAGS = 5;
const MAX_PHOTOS = 5;

// MongoDB document → API object (_id becomes a string reviewId).
const toApiReview = ({ _id, ...rest }) => ({ reviewId: String(_id), ...rest });

async function requireRestaurant(restaurantId) {
  const found = await query(GET_RESTAURANT_ID, [restaurantId]);
  if (found.rowCount === 0) throw new HttpError(404, `Restaurant ${restaurantId} not found.`);
}

// GET /api/restaurants/:id/reviews?page=1&limit=10
// Requirement (NoSQL): access pattern 1 — newest reviews for a restaurant,
// paginated, via the { restaurantId: 1, createdAt: -1 } index.
// → { restaurantId, page, limit, total, totalPages, reviews: [...] }
export async function listRestaurantReviews(req, res) {
  const restaurantId = requireId(req.params.id, 'id');
  const page = optionalInt(req.query.page, 'page', { min: 1, max: 1000 }) ?? 1;
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 50 }) ?? 10;
  await requireRestaurant(restaurantId);

  const filter = M.newestReviewsFilter(restaurantId);
  const [docs, total] = await Promise.all([
    reviews.find(filter).sort(M.newestReviewsSort).skip((page - 1) * limit).limit(limit).toArray(),
    reviews.countDocuments(filter),
  ]);
  res.json({
    restaurantId, page, limit, total, totalPages: Math.ceil(total / limit), reviews: docs.map(toApiReview),
  });
}

// GET /api/restaurants/:id/review-insights
// Requirement (NoSQL): access pattern 2 — rating distribution, average
// rating and top tags per restaurant (Dynamic Output C).
// → { restaurantId, reviewCount, avgRating, distribution: [{ stars, count, percent }] (1..5),
//     topTags: [{ tag, count }] }
export async function restaurantReviewInsights(req, res) {
  const restaurantId = requireId(req.params.id, 'id');
  await requireRestaurant(restaurantId);

  const [result] = await reviews.aggregate(M.reviewInsightsPipeline(restaurantId)).toArray();
  const summary = result.summary[0] ?? { reviewCount: 0, avgRating: null };
  const countFor = new Map(result.distribution.map((d) => [d._id, d.count]));
  const reviewCount = summary.reviewCount;

  res.json({
    restaurantId,
    reviewCount,
    avgRating: summary.avgRating === null ? null : Math.round(summary.avgRating * 100) / 100,
    distribution: [1, 2, 3, 4, 5].map((stars) => {
      const count = countFor.get(stars) ?? 0;
      return { stars, count, percent: reviewCount ? Math.round((count / reviewCount) * 1000) / 10 : 0 };
    }),
    topTags: result.topTags.map((t) => ({ tag: t._id, count: t.count })),
  });
}

// GET /api/orders/:id/review
// Requirement (NoSQL): "App reads/writes NoSQL" — the order page shows the
// order's review, or the review form if there is none yet (at most one per
// order, unique { orderId: 1 } index). Unknown orders are a 404.
// → { orderId, review: {...} | null }
export async function orderReview(req, res) {
  const orderId = requireId(req.params.id, 'id');
  const found = await query(Q.GET_ORDER_FOR_REVIEW, [orderId]);
  if (found.rowCount === 0) throw new HttpError(404, `Order ${orderId} not found.`);
  const doc = await reviews.findOne(M.reviewForOrderFilter(orderId));
  res.json({ orderId, review: doc ? toApiReview(doc) : null });
}

// GET /api/reviews/tags → ["fast-delivery", ...]
router.get('/tags', (req, res) => {
  res.json(REVIEW_TAGS);
});

// GET /api/reviews/search?q=&restaurantId=&limit=20
// Full-text search (reviews_text index), best matches first.
// → { q, restaurantId, reviews: [{ ..., score }] }
router.get('/search', async (req, res) => {
  const q = optionalString(req.query.q, 'q', { maxLength: 100 });
  if (q === null) throw new HttpError(400, 'q is required.');
  const restaurantId = optionalInt(req.query.restaurantId, 'restaurantId', { min: 1 });
  const limit = optionalInt(req.query.limit, 'limit', { min: 1, max: 50 }) ?? 20;

  let docs;
  try {
    docs = await reviews
      .find(M.textSearchFilter(q, restaurantId), { projection: M.textScoreProjection })
      .sort(M.textScoreSort)
      .limit(limit)
      .toArray();
  } catch (err) {
    if (err.codeName === 'IndexNotFound' || /text index required/i.test(err.message)) {
      throw new HttpError(503, 'Review search is unavailable: the text index is missing. Run npm run mongo:indexes.');
    }
    throw err;
  }
  res.json({ q, restaurantId, reviews: docs.map(toApiReview) });
});

// Validates the optional parts of a new review.
function parseReviewExtras(body) {
  let tags;
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags)) throw new HttpError(400, 'tags must be an array.');
    if (body.tags.length > MAX_TAGS) throw new HttpError(400, `At most ${MAX_TAGS} tags.`);
    const unknown = body.tags.find((t) => !REVIEW_TAGS.includes(t));
    if (unknown !== undefined) {
      throw new HttpError(400, `Unknown tag ${JSON.stringify(unknown)}. Allowed: ${REVIEW_TAGS.join(', ')}.`);
    }
    tags = [...new Set(body.tags)];
  }

  let dishRatings;
  if (body.dishRatings !== undefined) {
    if (!Array.isArray(body.dishRatings)) throw new HttpError(400, 'dishRatings must be an array.');
    dishRatings = body.dishRatings.map((d, i) => {
      if (d === null || typeof d !== 'object') throw new HttpError(400, `dishRatings[${i}] must be an object.`);
      return {
        menuItemId: bodyInt(d.menuItemId, `dishRatings[${i}].menuItemId`),
        rating: bodyInt(d.rating, `dishRatings[${i}].rating`, { min: 1, max: 5 }),
      };
    });
    const ids = dishRatings.map((d) => d.menuItemId);
    if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Each dish can be rated once.');
  }

  let photos;
  if (body.photos !== undefined) {
    if (!Array.isArray(body.photos)) throw new HttpError(400, 'photos must be an array of URLs.');
    if (body.photos.length > MAX_PHOTOS) throw new HttpError(400, `At most ${MAX_PHOTOS} photos.`);
    photos = body.photos.map((p, i) => {
      let url;
      try { url = typeof p === 'string' && p.length <= 500 ? new URL(p) : null; } catch { url = null; }
      if (!url || url.protocol !== 'https:') throw new HttpError(400, `photos[${i}] must be an https URL.`);
      return url.href;
    });
  }
  return { tags, dishRatings, photos };
}

// POST /api/reviews
// Requirement (NoSQL): "App reads/writes NoSQL" — writes: review form
// ("write review: SQL validation + MongoDB insert").
// Body: { orderId, customerId, rating (1-5), title?, body?, tags?, dishRatings?: [{ menuItemId, rating }], photos? }
// Rules: the order exists (404), belongs to customerId (403), is delivered
// (409), and has no review yet (409). restaurantId and customerName come
// from PostgreSQL, never from the client.
// → 201 { review }
router.post('/', async (req, res) => {
  const body = requireBody(req);
  const orderId = bodyInt(body.orderId, 'orderId');
  const customerId = bodyInt(body.customerId, 'customerId');
  const rating = bodyInt(body.rating, 'rating', { min: 1, max: 5 });
  const title = bodyText(body.title, 'title', { maxLength: 100 });
  const text = bodyText(body.body, 'body', { maxLength: 2000 });
  const { tags, dishRatings, photos } = parseReviewExtras(body);

  // 1. Validate against PostgreSQL.
  const found = await query(Q.GET_ORDER_FOR_REVIEW, [orderId]);
  if (found.rowCount === 0) throw new HttpError(404, `Order ${orderId} not found.`);
  const order = found.rows[0];
  if (order.customerId !== customerId) throw new HttpError(403, 'You can only review your own orders.');
  if (order.status !== 'delivered') {
    throw new HttpError(409, `Only delivered orders can be reviewed; this order is ${order.status}.`);
  }

  let namedDishRatings;
  if (dishRatings) {
    const dishes = new Map((await query(Q.GET_ORDER_DISHES, [orderId])).rows.map((d) => [d.menuItemId, d.name]));
    namedDishRatings = dishRatings.map((d) => {
      if (!dishes.has(d.menuItemId)) throw new HttpError(400, `Menu item ${d.menuItemId} was not in this order.`);
      return { menuItemId: d.menuItemId, name: dishes.get(d.menuItemId), rating: d.rating };
    });
  }

  // 2. Once per order (friendly check; the unique index is the guarantee).
  if (await reviews.findOne(M.reviewForOrderFilter(orderId), { projection: { _id: 1 } })) {
    throw new HttpError(409, 'This order has already been reviewed.');
  }

  // 3. Insert into MongoDB. Same shape as the seed; optional fields are left
  // out rather than stored empty.
  const doc = {
    restaurantId: order.restaurantId,
    orderId,
    customerId,
    customerName: order.customerName, // copied; can go stale (design doc tradeoff)
    rating,
  };
  if (title) doc.title = title;
  if (text) doc.body = text;
  if (tags?.length) doc.tags = tags;
  if (namedDishRatings?.length) doc.dishRatings = namedDishRatings;
  if (photos?.length) doc.photos = photos;
  doc.helpfulVotes = 0;
  doc.createdAt = new Date();

  try {
    const { insertedId } = await reviews.insertOne(doc);
    res.status(201).json({ review: toApiReview({ _id: insertedId, ...doc }) });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'This order has already been reviewed.');
    throw err;
  }
});

export default router;
