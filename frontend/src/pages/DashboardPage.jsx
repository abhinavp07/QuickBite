import { useActingAs } from '../context/ActingAsContext.jsx';
import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/dashboard" — Restaurant Sales Dashboard (Dynamic Output A). Managers see
// their own restaurant; administrators can pick any restaurant or all.
export default function DashboardPage() {
  const { user } = useActingAs();
  const scope = user.role === 'manager' ? user.restaurantName : 'all restaurants';
  return (
    <PagePlaceholder
      title={`Sales dashboard — ${scope}`}
      endpoints={[
        'GET /api/analytics/revenue?restaurantId=&start=&end=&groupBy=day|week',
        'GET /api/analytics/top-items?restaurantId=&start=&end=&limit=10',
      ]}
    >
      KPI tiles, a revenue line chart by day or week, and the top-10 items, for a chosen date
      range.
    </PagePlaceholder>
  );
}
