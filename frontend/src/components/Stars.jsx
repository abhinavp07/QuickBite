// Read-only star rating, e.g. ★★★★☆ for 4 (rounded to the nearest star).
export default function Stars({ rating, max = 5 }) {
  const full = Math.round(rating);
  return (
    <span className="stars" role="img" aria-label={`${rating} out of ${max} stars`}>
      {'★'.repeat(full)}
      <span className="stars-empty">{'★'.repeat(max - full)}</span>
    </span>
  );
}
