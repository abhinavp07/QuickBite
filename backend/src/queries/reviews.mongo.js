// MongoDB queries on the reviews collection, kept next to the SQL so every
// database query in the backend lives in src/queries/.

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
