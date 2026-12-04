// GET /api/restaurants            search + filters, with ratings from MongoDB
// GET /api/restaurants/:id/menu   a restaurant's menu grouped by category
import { Router } from 'express';
import { query } from '../db/postgres.js';
import { reviews } from '../db/mongo.js';
import { HttpError } from '../middleware/errors.js';
import * as Q from '../queries/restaurants.js';
import { ratingSummaryPipeline } from '../queries/reviews.mongo.js';
import { createMenuItem } from './menuItems.js';
import { listRestaurantReviews, restaurantReviewInsights } from './reviews.js';
import { listRestaurantOrders } from './orders.js';
import {
  optionalString, optionalInt, optionalBoolean, requireId, escapeLike,
} from '../utils/validate.js';

const router = Router();

// Average rating and review count per restaurant id, from MongoDB.
// Returns null (instead of failing the whole request) if MongoDB is
// unavailable, so the restaurant list still loads without ratings.
async function ratingsByRestaurant(restaurantIds) {
  if (restaurantIds.length === 0) return new Map();
  try {
    const rows = await reviews.aggregate(ratingSummaryPipeline(restaurantIds)).toArray();
    return new Map(rows.map((r) => [r.restaurantId, r]));
  } catch (err) {
    console.error(`Ratings unavailable: ${err.message}`);
    return null;
  }
}

// GET /api/restaurants?search=&cuisine=&priceTier=
// Requirement: User query #1 (restaurant search + filters), merged with a
// MongoDB aggregation (avg rating, review count).
// Each restaurant gets:
//   avgRating    number, or null if it has no reviews
//   reviewCount  number (0 if no reviews)
// Both are null when MongoDB could not be reached.
router.get('/', async (req, res) => {
  const search = optionalString(req.query.search, 'search', { maxLength: 100 });
  const cuisine = optionalString(req.query.cuisine, 'cuisine', { maxLength: 50 });
  const priceTier = optionalInt(req.query.priceTier, 'priceTier', { min: 1, max: 4 });

  const { rows } = await query(Q.SEARCH_RESTAURANTS, [
    search === null ? null : escapeLike(search),
    cuisine,
    priceTier,
  ]);

  const ratings = await ratingsByRestaurant(rows.map((r) => r.restaurantId));
  res.json(rows.map((r) => {
    const rating = ratings?.get(r.restaurantId);
    return {
      ...r,
      avgRating: rating?.avgRating ?? null,
      reviewCount: ratings ? (rating?.reviewCount ?? 0) : null,
    };
  }));
});

// GET /api/restaurants/:id/menu?includeUnavailable=false
// { restaurant: {...}, categories: [{ category, items: [{ menuItemId, name, price, isAvailable }] }] }
// Only available items unless includeUnavailable=true (manager view).
router.get('/:id/menu', async (req, res) => {
  const restaurantId = requireId(req.params.id, 'id');
  const includeUnavailable = optionalBoolean(req.query.includeUnavailable, 'includeUnavailable');

  const [restaurant, menu] = await Promise.all([
    query(Q.GET_RESTAURANT, [restaurantId]),
    query(Q.GET_MENU_BY_CATEGORY, [restaurantId, includeUnavailable]),
  ]);
  if (restaurant.rowCount === 0) throw new HttpError(404, `Restaurant ${restaurantId} not found.`);

  res.json({ restaurant: restaurant.rows[0], categories: menu.rows });
});

// POST /api/restaurants/:id/menu-items — handler lives with the other menu
// item routes in routes/menuItems.js.
router.post('/:id/menu-items', createMenuItem);

// Review endpoints scoped to a restaurant — handlers in routes/reviews.js.
// Incoming orders for the restaurant's manager — handler in routes/orders.js.
router.get('/:id/orders', listRestaurantOrders);

router.get('/:id/reviews', listRestaurantReviews);
router.get('/:id/review-insights', restaurantReviewInsights);

export default router;
