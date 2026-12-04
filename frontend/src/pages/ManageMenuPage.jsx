import { useActingAs } from '../context/ActingAsContext.jsx';
import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/manage/menu" — the manager's menu editor (CUD #2, menu item CRUD).
export default function ManageMenuPage() {
  const { user } = useActingAs();
  return (
    <PagePlaceholder
      title={`Menu — ${user.restaurantName}`}
      endpoints={[
        `GET /api/restaurants/${user.restaurantId}/menu?includeUnavailable=true`,
        `POST /api/restaurants/${user.restaurantId}/menu-items`,
        'PUT /api/menu-items/:id',
        'DELETE /api/menu-items/:id',
      ]}
    >
      Add, edit and remove menu items. Items that have been ordered are hidden instead of
      deleted, so order history is kept.
    </PagePlaceholder>
  );
}
