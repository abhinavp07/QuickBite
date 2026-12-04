import { lazy, Suspense } from 'react';
import Stars from './Stars.jsx';
import { formatCount, formatTag, plural } from '../format.js';

// The chart library loads only once there is a distribution to draw.
const StarDistributionChart = lazy(() => import('../charts/StarDistributionChart.jsx'));

// Review Insights (Dynamic Output C, NoSQL access pattern 2): average
// rating, star distribution chart and top tags, from
// GET /api/restaurants/:id/review-insights.
export default function ReviewInsights({ insights }) {
  const { reviewCount, avgRating, distribution, topTags } = insights;
  if (reviewCount === 0) return <p className="muted insights-empty">No reviews yet, so there are no insights to show.</p>;

  return (
    <div className="insights">
      <div className="insights-score">
        <div className="insights-avg">{avgRating.toFixed(1)}</div>
        <Stars rating={avgRating} />
        <div className="muted">{plural(reviewCount, 'review')}</div>
      </div>

      <div>
        <h3 className="insights-heading">Rating distribution</h3>
        <Suspense fallback={<div className="chart-placeholder small-placeholder muted">Loading chart…</div>}>
          <StarDistributionChart distribution={distribution} />
        </Suspense>
      </div>

      <div>
        <h3 className="insights-heading">Top tags</h3>
        {topTags.length === 0 ? (
          <p className="muted small">No tags yet.</p>
        ) : (
          <ol className="top-tags">
            {topTags.map((t) => (
              <li key={t.tag}>
                <span className="tag">{formatTag(t.tag)}</span>
                <span className="muted small">{formatCount(t.count)} {t.count === 1 ? 'mention' : 'mentions'}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
