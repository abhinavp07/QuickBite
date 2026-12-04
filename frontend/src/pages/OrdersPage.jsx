import { useActingAs } from '../context/ActingAsContext.jsx';
import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/orders" — the customer's order history (3+ table op #1, User query #2).
export default function OrdersPage() {
  const { user } = useActingAs();
  return (
    <PagePlaceholder
      title="My orders"
      endpoints={[`GET /api/customers/${user.id}/orders?status=&limit=&offset=`]}
    >
      {user.name}&apos;s orders, newest first, filterable by status.
    </PagePlaceholder>
  );
}
