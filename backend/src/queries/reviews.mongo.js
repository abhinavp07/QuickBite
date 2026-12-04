// MongoDB queries on the reviews collection, kept next to the SQL so every
// database query in the backend lives in src/queries/.

// Requirement (NoSQL): access pattern 1 — "Newest reviews for a restaurant,
// paginated". Equality on restaurantId + sort on createdAt descending is
// exactly the { restaurantId: 1, createdAt: -1 } index, so MongoDB walks
// the index in order (IXSCAN, no in-memory SORT) and reads only
// skip + limit entries. The sort must stay { createdAt: -1 } alone: adding
// a tie-breaker the index doesn't contain would bring back a SORT stage.
export const newestReviewsFilter = (restaurantId) => ({ restaurantId });
export const newestReviewsSort = { createdAt: -1 };

// Requirement (NoSQL): access pattern 2 — "Rating distribution, avg rating,
// top tags per restaurant" (Dynamic Output C, Review Insights).
// $match on restaurantId uses the same index; $facet then computes three
// results from that one set of reviews:
//   summary       review count and average rating
//   distribution  number of reviews per star rating (stars with no
//                 reviews are absent; the route fills them with 0)
//   topTags       the 5 most used tags ($unwind the tags array, count,
//                 most used first, ties alphabetical)
export const reviewInsightsPipeline = (restaurantId) => [
  { $match: { restaurantId } },
  {
    $facet: {
      summary: [
        { $group: { _id: null, reviewCount: { $sum: 1 }, avgRating: { $avg: '$rating' } } },
      ],
      distribution: [
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ],
      topTags: [
        { $unwind: '$tags' },
        { $group: { _id: '$tags', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 5 },
      ],
    },
  },
];

// Requirement (NoSQL): "App reads/writes NoSQL" — review form (write).
// One review per order: used for the friendly "already reviewed" check;
// the unique { orderId: 1 } index enforces it.
export const reviewForOrderFilter = (orderId) => ({ orderId });

// Requirement (NoSQL): "App reads/writes NoSQL" — order history shows which
// delivered orders already have a review ("Leave a review" vs "Reviewed").
// One query for a whole page of orders; served by the unique { orderId: 1 }
// index. Only orderId is returned.
export const reviewedOrdersFilter = (orderIds) => ({ orderId: { $in: orderIds } });
export const reviewedOrdersProjection = { _id: 0, orderId: 1 };

// Requirement: none (optional feature) — full-text search over review
// title, body and tags, using the reviews_text index. Best matches first
// (textScore), optionally within one restaurant.
export const textSearchFilter = (text, restaurantId) => ({
  $text: { $search: text },
  ...(restaurantId === null ? {} : { restaurantId }),
});
export const textScoreProjection = { score: { $meta: 'textScore' } };
export const textScoreSort = { score: { $meta: 'textScore' }, createdAt: -1 };

// Requirement (NoSQL): access pattern 2 "rating distribution, avg rating,
// top tags per restaurant" — the avg rating and review count part; also
// "App reads NoSQL". Used to merge ratings into the restaurant list
// (User query #1).
// Starts with $match on restaurantId, the leading key of the
// { restaurantId: 1, createdAt: -1 } index, so only the listed restaurants'
// reviews are read. Restaurants without reviews produce no output row.
export const ratingSummaryPipeline = (restaurantIds) => [
  { $match: { restaurantId: { $in: restaurantIds } } },
  {
    $group: {
      _id: '$restaurantId',
      avgRating: { $avg: '$rating' },
      reviewCount: { $sum: 1 },
    },
  },
  {
    $project: {
      _id: 0,
      restaurantId: '$_id',
      avgRating: { $round: ['$avgRating', 2] },
      reviewCount: 1,
    },
  },
];
