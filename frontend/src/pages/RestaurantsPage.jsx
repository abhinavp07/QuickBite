import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/" — search and filter restaurants (User query #1).
export default function RestaurantsPage() {
  return (
    <PagePlaceholder
      title="Restaurants"
      endpoints={['GET /api/restaurants?search=&cuisine=&priceTier=', 'GET /api/cuisines']}
    >
      Search restaurants by name or cuisine, filter by cuisine and price tier, and see each
      restaurant's average rating.
    </PagePlaceholder>
  );
}
