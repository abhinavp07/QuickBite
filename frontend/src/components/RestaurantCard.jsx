import { Link } from 'react-router';
import Stars from './Stars.jsx';
import { formatCount, formatPriceTier } from '../format.js';

// Rating line for a restaurant. reviewCount is null when the API couldn't
// reach MongoDB, which is different from "no reviews yet".
export function RatingLine({ avgRating, reviewCount }) {
  if (reviewCount === null) return <span className="muted">Ratings unavailable</span>;
  if (reviewCount === 0 || avgRating === null) return <span className="muted">No reviews yet</span>;
  return (
    <span className="rating-line">
      <Stars rating={avgRating} /> <strong>{avgRating.toFixed(1)}</strong>
      <span className="muted"> ({formatCount(reviewCount)})</span>
    </span>
  );
}

export default function RestaurantCard({ restaurant }) {
  const { restaurantId, name, cuisine, address, priceTier, isOpen } = restaurant;
  return (
    <Link to={`/restaurants/${restaurantId}`} className={`restaurant-card card${isOpen ? '' : ' closed'}`}>
      <div className="restaurant-card-top">
        <h2>{name}</h2>
        {!isOpen && <span className="badge">Closed</span>}
      </div>
      <div className="muted">{cuisine} · {formatPriceTier(priceTier)}</div>
      <RatingLine avgRating={restaurant.avgRating} reviewCount={restaurant.reviewCount} />
      <div className="muted small">{address}</div>
    </Link>
  );
}
