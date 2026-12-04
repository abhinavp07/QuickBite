import { useActingAs } from '../context/ActingAsContext.jsx';
import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/manage/orders" — incoming orders for the manager's restaurant (CUD #2).
export default function ManageOrdersPage() {
  const { user } = useActingAs();
  return (
    <PagePlaceholder
      title={`Incoming orders — ${user.restaurantName}`}
      endpoints={['PATCH /api/orders/:id/status']}
    >
      Orders waiting to be prepared or sent out, with buttons to advance or cancel each one.
    </PagePlaceholder>
  );
}
