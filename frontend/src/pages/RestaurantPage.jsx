import { useParams } from 'react-router';
import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/restaurants/:id" — menu, reviews and review insights for one restaurant.
export default function RestaurantPage() {
  const { id } = useParams();
  return (
    <PagePlaceholder
      title={`Restaurant #${id}`}
      endpoints={[
        `GET /api/restaurants/${id}/menu`,
        `GET /api/restaurants/${id}/reviews?page=`,
        `GET /api/restaurants/${id}/review-insights`,
      ]}
    >
      The menu grouped by category with "Add to cart", the newest reviews, and review insights
      (star distribution, average rating, top tags).
    </PagePlaceholder>
  );
}
