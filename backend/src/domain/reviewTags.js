export const POSITIVE_TAGS = ['hot-food', 'good-portions', 'great-value', 'friendly-driver',
  'well-packaged', 'authentic', 'would-order-again'];
export const NEGATIVE_TAGS = ['cold-food', 'small-portions', 'missing-item'];
export const FAST_TAG = 'fast-delivery';
export const SLOW_TAG = 'slow-delivery';

export const REVIEW_TAGS = [FAST_TAG, ...POSITIVE_TAGS, SLOW_TAG, ...NEGATIVE_TAGS];
