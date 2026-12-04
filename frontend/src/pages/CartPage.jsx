import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/cart" — review the cart and place the order (CUD #1).
export default function CartPage() {
  return (
    <PagePlaceholder title="Cart" endpoints={['POST /api/orders']}>
      Items added from a restaurant's menu, quantities, an optional tip, and "Place order".
    </PagePlaceholder>
  );
}
