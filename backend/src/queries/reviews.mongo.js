// Requirement (NoSQL): access pattern 1 — "Newest reviews for a restaurant, paginated".
export const newestReviewsFilter = (restaurantId) => ({ restaurantId });
export const newestReviewsSort = { createdAt: -1 };

// Requirement (NoSQL): access pattern 2 — "Rating distribution, avg rating, top tags per restaurant".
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
export const reviewForOrderFilter = (orderId) => ({ orderId });

// Requirement (NoSQL): "App reads/writes NoSQL" — which orders already have a review.
export const reviewedOrdersFilter = (orderIds) => ({ orderId: { $in: orderIds } });
export const reviewedOrdersProjection = { _id: 0, orderId: 1 };

// Requirement: none — review text search (reviews_text index).
export const textSearchFilter = (text, restaurantId) => ({
  $text: { $search: text },
  ...(restaurantId === null ? {} : { restaurantId }),
});
export const textScoreProjection = { score: { $meta: 'textScore' } };
export const textScoreSort = { score: { $meta: 'textScore' }, createdAt: -1 };

// Requirement (NoSQL): access pattern 2 — avg rating and review count per restaurant.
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
