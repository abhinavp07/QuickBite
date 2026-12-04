import { useRef, useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { formatTag } from '../format.js';
import StarInput from './StarInput.jsx';

// Limits the API enforces for POST /api/reviews (repeated here only so the
// form can stop you before you submit).
const MAX_TAGS = 5;
const MAX_TITLE = 100;
const MAX_BODY = 2000;

// "Leave a review" for a delivered order (POST /api/reviews → MongoDB).
// The tag checkboxes come from GET /api/reviews/tags; per-dish ratings are
// offered for the dishes in this order and are optional.
// onSubmitted(review) runs after a successful post; onAlreadyReviewed()
// when the API says this order has a review already (e.g. from another tab).
export default function ReviewForm({ order, customerId, onSubmitted, onAlreadyReviewed }) {
  const tagOptions = useApi('/reviews/tags');
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState([]);
  const [dishRatings, setDishRatings] = useState({}); // menuItemId → 1-5
  const [showRatingError, setShowRatingError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const inFlight = useRef(false);

  const toggleTag = (tag) => {
    setTags((t) => (t.includes(tag) ? t.filter((x) => x !== tag) : [...t, tag]));
  };
  const rateDish = (menuItemId, n) => setDishRatings((d) => ({ ...d, [menuItemId]: n }));
  const clearDish = (menuItemId) => setDishRatings(({ [menuItemId]: _, ...rest }) => rest);

  const submit = async (e) => {
    e.preventDefault();
    if (rating === 0) {
      setShowRatingError(true);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);

    // Optional fields are only sent when filled in.
    const review = { orderId: order.orderId, customerId, rating };
    if (title.trim()) review.title = title.trim();
    if (body.trim()) review.body = body.trim();
    if (tags.length) review.tags = tags;
    const dishes = Object.entries(dishRatings).map(([id, r]) => ({ menuItemId: Number(id), rating: r }));
    if (dishes.length) review.dishRatings = dishes;

    try {
      const { review: saved } = await api.post('/reviews', review);
      onSubmitted(saved);
    } catch (err) {
      setError(err);
      if (err.status === 409 && /already been reviewed/.test(err.message)) onAlreadyReviewed?.();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form className="review-form" onSubmit={submit} noValidate>
      <div className="form-row">
        <span className="form-label">Overall rating <span className="error-text">*</span></span>
        <StarInput
          value={rating}
          onChange={(n) => { setRating(n); setShowRatingError(false); }}
          label="Overall rating"
          invalid={showRatingError}
        />
        {showRatingError && <p className="error-text small" role="alert">Choose a star rating.</p>}
      </div>

      <label className="form-row">
        <span className="form-label">Title <span className="muted">(optional)</span></span>
        <input value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} placeholder="Sum it up" />
      </label>

      <label className="form-row">
        <span className="form-label">Review <span className="muted">(optional)</span></span>
        <textarea rows={4} value={body} maxLength={MAX_BODY} onChange={(e) => setBody(e.target.value)} placeholder="What did you think of the food and the delivery?" />
        <span className="muted small counter">{body.length} / {MAX_BODY}</span>
      </label>

      <fieldset className="form-row">
        <legend className="form-label">Tags <span className="muted">(up to {MAX_TAGS})</span></legend>
        {tagOptions.error && <p className="error-text small">Couldn&apos;t load tags: {tagOptions.error.message}</p>}
        <div className="tag-checkboxes">
          {(tagOptions.data ?? []).map((tag) => {
            const checked = tags.includes(tag);
            return (
              <label key={tag} className={`tag-checkbox${checked ? ' checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && tags.length >= MAX_TAGS}
                  onChange={() => toggleTag(tag)}
                />
                {formatTag(tag)}
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="form-row">
        <legend className="form-label">Rate the dishes <span className="muted">(optional)</span></legend>
        <ul className="dish-rating-inputs">
          {order.items.map((item) => (
            <li key={item.menuItemId}>
              <span>{item.name}</span>
              <span className="dish-rating-control">
                <StarInput
                  size="small"
                  value={dishRatings[item.menuItemId] ?? 0}
                  onChange={(n) => rateDish(item.menuItemId, n)}
                  label={`Rating for ${item.name}`}
                />
                {dishRatings[item.menuItemId] && (
                  <button type="button" className="link-button small" onClick={() => clearDish(item.menuItemId)} aria-label={`Clear rating for ${item.name}`}>
                    Clear
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </fieldset>

      {error && <div className="error-box" role="alert"><p>{error.message}</p></div>}
      <div>
        <button type="submit" disabled={submitting}>{submitting ? 'Posting…' : 'Post review'}</button>
      </div>
    </form>
  );
}
