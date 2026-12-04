import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useApi } from '../hooks/useApi.js';
import { useCart } from '../context/CartContext.jsx';
import { useActingAs } from '../context/ActingAsContext.jsx';
import Status from '../components/Status.jsx';
import QuantityStepper from '../components/QuantityStepper.jsx';
import ReviewInsights from '../components/ReviewInsights.jsx';
import ReviewCard from '../components/ReviewCard.jsx';
import Pagination from '../components/Pagination.jsx';
import { formatMoney, formatPriceTier, plural } from '../format.js';

// The API accepts review pages 1-1000.
const toPage = (value) => Math.min(1000, Math.max(1, Number.parseInt(value, 10) || 1));

// "/restaurants/:id" — menu by category with "Add to cart" (view menu, SQL),
// review insights (NoSQL access pattern 2) and newest reviews, paginated
// with ?page= (NoSQL access pattern 1).
export default function RestaurantPage() {
  const { id } = useParams();
  // Remount per restaurant, so one restaurant's data never shows on another's page.
  return <RestaurantView key={id} id={id} />;
}

function RestaurantView({ id }) {
  const menu = useApi(`/restaurants/${id}/menu`);

  if (!menu.data) {
    return (
      <section>
        <Status loading={menu.loading} error={menu.error} onRetry={menu.error?.status === 404 ? undefined : menu.reload} />
        {menu.error && <p><Link to="/">← All restaurants</Link></p>}
      </section>
    );
  }

  const { restaurant, categories } = menu.data;
  return (
    <section>
      <p className="breadcrumb"><Link to="/">← All restaurants</Link></p>
      <header className="restaurant-header">
        <div>
          <h1>{restaurant.name}</h1>
          <div className="muted">
            {restaurant.cuisine} · {formatPriceTier(restaurant.priceTier)} · {restaurant.address}
          </div>
        </div>
        {!restaurant.isOpen && <span className="badge">Closed</span>}
      </header>

      <div className="restaurant-layout">
        <Menu restaurant={restaurant} categories={categories} />
        <CartSummary restaurant={restaurant} />
      </div>

      <Reviews restaurantId={id} />
    </section>
  );
}

function Menu({ restaurant, categories }) {
  const { user } = useActingAs();
  const cart = useCart();
  const [conflict, setConflict] = useState(null); // item waiting on "start a new cart?"
  const canOrder = cart.enabled && restaurant.isOpen;

  const add = (item) => {
    if (cart.addItem(restaurant, item).conflict) setConflict(item);
    else setConflict(null);
  };

  return (
    <div className="menu">
      {!restaurant.isOpen && (
        <p className="notice-inline">This restaurant is closed and isn&apos;t taking orders right now.</p>
      )}
      {restaurant.isOpen && !cart.enabled && user && (
        <p className="notice-inline">
          You&apos;re acting as a {user.role === 'admin' ? 'administrator' : 'restaurant manager'}.
          Switch to a customer in <strong>Acting as</strong> to order.
        </p>
      )}

      {conflict && cart.restaurant && (
        <div className="notice-inline warning" role="alert">
          <p>
            Your cart has items from <strong>{cart.restaurant.name}</strong>. An order can only come from
            one restaurant.
          </p>
          <div className="button-row">
            <button type="button" onClick={() => { cart.startNewCart(restaurant, conflict); setConflict(null); }}>
              Start a new cart with {conflict.name}
            </button>
            <button type="button" className="secondary" onClick={() => setConflict(null)}>Keep my cart</button>
          </div>
        </div>
      )}

      {categories.length === 0 && <p className="muted">This restaurant has no menu items yet.</p>}

      {categories.map(({ category, items }) => (
        <section key={category} className="menu-category">
          <h2>{category}</h2>
          <ul className="menu-items">
            {items.map((item) => {
              const quantity = cart.restaurant?.restaurantId === restaurant.restaurantId
                ? cart.quantityOf(item.menuItemId) : 0;
              return (
                <li key={item.menuItemId} className="menu-item">
                  <div>
                    <div className="menu-item-name">{item.name}</div>
                    <div className="muted">{formatMoney(item.price)}</div>
                  </div>
                  {canOrder && (quantity > 0
                    ? <QuantityStepper quantity={quantity} label={item.name} onChange={(n) => cart.setQuantity(item.menuItemId, n)} />
                    : <button type="button" onClick={() => add(item)} aria-label={`Add ${item.name} to cart`}>Add to cart</button>)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Side panel: what's in the cart, with a link to check out.
function CartSummary({ restaurant }) {
  const cart = useCart();
  if (!cart.enabled) return null;

  let body;
  if (!cart.restaurant) {
    body = <p className="muted">Your cart is empty.</p>;
  } else if (cart.restaurant.restaurantId !== restaurant.restaurantId) {
    body = (
      <p className="muted">
        Your cart has {plural(cart.itemCount, 'item')} from{' '}
        <Link to={`/restaurants/${cart.restaurant.restaurantId}`}>{cart.restaurant.name}</Link>.
      </p>
    );
  } else {
    body = (
      <>
        <ul className="cart-summary-items">
          {cart.items.map((i) => (
            <li key={i.menuItemId}><span>{i.quantity} × {i.name}</span><span>{formatMoney(i.price * i.quantity)}</span></li>
          ))}
        </ul>
        <div className="cart-summary-total">
          <span>Subtotal</span><strong>{formatMoney(cart.subtotal)}</strong>
        </div>
      </>
    );
  }

  return (
    <aside className="card cart-summary" aria-label="Cart">
      <h2>Your cart</h2>
      {body}
      {cart.itemCount > 0 && <Link to="/cart" className="button">Go to checkout ({cart.itemCount})</Link>}
    </aside>
  );
}

function Reviews({ restaurantId }) {
  const [params, setParams] = useSearchParams();
  const page = toPage(params.get('page'));
  const insights = useApi(`/restaurants/${restaurantId}/review-insights`);
  const reviews = useApi(`/restaurants/${restaurantId}/reviews`, { page });

  const goTo = (p) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (p > 1) next.set('page', p);
      else next.delete('page');
      return next;
    }, { preventScrollReset: true });
    document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const data = reviews.data;
  return (
    <section id="reviews" className="reviews-section">
      <h2>Reviews</h2>
      <div className="reviews-layout">
        <div className="card">
          <Status loading={insights.loading} error={insights.error} onRetry={insights.reload} />
          {insights.data && <ReviewInsights insights={insights.data} />}
        </div>

        <div>
          <Status loading={reviews.loading && !data} error={reviews.error} onRetry={reviews.reload} />
          {data && data.total === 0 && <p className="muted">Be the first to review after your order arrives.</p>}
          {data && data.total > 0 && data.reviews.length === 0 && (
            <p className="muted">
              There are no reviews on page {page}.{' '}
              <button type="button" className="link-button" onClick={() => goTo(1)}>Go to the newest reviews</button>
            </p>
          )}
          {data && data.reviews.length > 0 && (
            <div className={reviews.loading ? 'stale' : undefined}>
              {data.reviews.map((r) => <ReviewCard key={r.reviewId} review={r} />)}
            </div>
          )}
          {data && (
            <Pagination page={page} totalPages={data.totalPages} onChange={goTo} disabled={reviews.loading} />
          )}
        </div>
      </div>
    </section>
  );
}
