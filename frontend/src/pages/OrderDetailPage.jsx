import { useParams } from 'react-router';
import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/orders/:id" — order detail, live tracking timeline, and the review form.
export default function OrderDetailPage() {
  const { id } = useParams();
  return (
    <PagePlaceholder
      title={`Order #${id}`}
      endpoints={[`GET /api/orders/${id}`, `GET /api/orders/${id}/tracking`, 'POST /api/reviews']}
    >
      Items, totals and driver; the delivery tracking timeline; and, once delivered, a form to
      review the order.
    </PagePlaceholder>
  );
}
