import { useState } from 'react';
import Stars from './Stars.jsx';
import { formatDate, formatTag, plural } from '../format.js';

export default function ReviewCard({ review }) {
  return (
    <article className="review">
      <header className="review-header">
        <Stars rating={review.rating} />
        {review.title && <strong>{review.title}</strong>}
      </header>
      <div className="muted small">
        {review.customerName} · {formatDate(review.createdAt)}
        {review.helpfulVotes > 0 && <> · {plural(review.helpfulVotes, 'person', 'people')} found this helpful</>}
      </div>
      {review.body && <p className="review-body">{review.body}</p>}

      {review.dishRatings?.length > 0 && (
        <ul className="dish-ratings">
          {review.dishRatings.map((d) => (
            <li key={d.menuItemId}>{d.name} <Stars rating={d.rating} /></li>
          ))}
        </ul>
      )}

      {review.tags?.length > 0 && (
        <ul className="tag-list">
          {review.tags.map((t) => <li key={t} className="tag">{formatTag(t)}</li>)}
        </ul>
      )}

      {review.photos?.length > 0 && (
        <div className="review-photos">
          {review.photos.map((url, i) => <ReviewPhoto key={url} url={url} n={i + 1} />)}
        </div>
      )}
    </article>
  );
}

function ReviewPhoto({ url, n }) {
  const [failed, setFailed] = useState(false);
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {failed
        ? `Photo ${n}`
        : <img src={url} alt={`Review photo ${n}`} loading="lazy" onError={() => setFailed(true)} />}
    </a>
  );
}
