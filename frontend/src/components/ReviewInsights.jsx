import Stars from './Stars.jsx';
import { formatCount, formatTag, plural } from '../format.js';

// Review insights (Dynamic Output C): average rating, star distribution and
// top tags, from GET /api/restaurants/:id/review-insights.
export default function ReviewInsights({ insights }) {
  const { reviewCount, avgRating, distribution, topTags } = insights;
  if (reviewCount === 0) return <p className="muted">No reviews yet.</p>;

  return (
    <div className="insights">
      <div className="insights-score">
        <div className="insights-avg">{avgRating.toFixed(1)}</div>
        <Stars rating={avgRating} />
        <div className="muted">{plural(reviewCount, 'review')}</div>
      </div>

      <ul className="distribution" aria-label="Rating distribution">
        {[...distribution].reverse().map((d) => (
          <li key={d.stars}>
            <span className="distribution-label">{d.stars} ★</span>
            <span className="bar" aria-hidden="true"><span style={{ width: `${d.percent}%` }} /></span>
            <span className="distribution-value">{d.percent}% <span className="muted">({formatCount(d.count)})</span></span>
          </li>
        ))}
      </ul>

      {topTags.length > 0 && (
        <div>
          <div className="muted small">Mentioned most</div>
          <ul className="tag-list">
            {topTags.map((t) => (
              <li key={t.tag} className="tag">{formatTag(t.tag)} <span className="muted">{formatCount(t.count)}</span></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
