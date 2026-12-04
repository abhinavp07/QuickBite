import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useCart } from '../context/CartContext.jsx';
import { useActingAs } from '../context/ActingAsContext.jsx';
import Status from '../components/Status.jsx';
import QuantityStepper from '../components/QuantityStepper.jsx';
import { formatDateTime, formatMoney, plural, roundCents } from '../format.js';

const TIP_PERCENTS = [0, 10, 15, 20];
const MAX_TIP = 999.99; // the API's limit for tip

// "/cart" — review the cart and place the order (CUD #1, POST /api/orders).
// Remounted per customer, so a confirmation never shows for the wrong user.
export default function CartPage() {
  const { user } = useActingAs();
  return <Checkout key={user.key} customerId={user.id} />;
}

function Checkout({ customerId }) {
  const cart = useCart();
  const [placed, setPlaced] = useState(null); // { order, trackingEventLogged, shownTotal }

  if (placed) return <Confirmation {...placed} />;

  if (!cart.restaurant) {
    return (
      <section>
        <h1>Cart</h1>
        <div className="notice">
          <p>Your cart is empty.</p>
          <Link to="/" className="button">Browse restaurants</Link>
        </div>
      </section>
    );
  }
  return <CartReview key={cart.restaurant.restaurantId} customerId={customerId} onPlaced={setPlaced} />;
}

// Parses the tip choice into a number, or an error message.
function tipAmount(choice, custom, subtotal) {
  if (choice !== 'custom') return { tip: roundCents((subtotal * Number(choice)) / 100) };
  if (custom.trim() === '') return { tip: 0 };
  const value = Number(custom);
  if (!Number.isFinite(value) || value < 0) return { error: 'Enter a tip of $0 or more.' };
  if (value > MAX_TIP) return { error: `The tip can be at most ${formatMoney(MAX_TIP)}.` };
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-9) return { error: 'Use at most 2 decimal places.' };
  return { tip: value };
}

function CartReview({ customerId, onPlaced }) {
  const cart = useCart();
  // Re-read the menu: current prices, availability, open/closed and the
  // delivery fee all come from the API, not from what was saved in the cart.
  const menu = useApi(`/restaurants/${cart.restaurant.restaurantId}/menu`);
  const [tipChoice, setTipChoice] = useState('15');
  const [customTip, setCustomTip] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const inFlight = useRef(false);

  const current = new Map(
    (menu.data?.categories ?? []).flatMap((c) => c.items).map((i) => [i.menuItemId, i]),
  );
  const restaurant = menu.data?.restaurant;
  const lines = cart.items.map((item) => {
    const now = current.get(item.menuItemId);
    return {
      ...item,
      available: !menu.data || Boolean(now),
      price: now ? now.price : item.price,
      priceWas: now && now.price !== item.price ? item.price : null,
    };
  });
  const unavailable = menu.data ? lines.filter((l) => !l.available) : [];
  const payable = lines.filter((l) => l.available);
  const subtotal = roundCents(payable.reduce((s, l) => s + l.price * l.quantity, 0));
  const payableCount = payable.reduce((n, l) => n + l.quantity, 0);
  const { tip, error: tipError } = tipAmount(tipChoice, customTip, subtotal);
  const deliveryFee = restaurant?.deliveryFee ?? null;
  const total = deliveryFee === null || tipError ? null : roundCents(subtotal + deliveryFee + tip);

  let blocked = null;
  if (!menu.data) blocked = 'Loading the latest menu…';
  else if (!restaurant.isOpen) blocked = `${restaurant.name} is closed and isn't taking orders right now.`;
  else if (unavailable.length > 0) blocked = 'Remove the items that are no longer available to continue.';
  else if (tipError) blocked = tipError;

  const placeOrder = async () => {
    if (blocked || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await api.post('/orders', {
        customerId,
        restaurantId: cart.restaurant.restaurantId,
        items: cart.items.map(({ menuItemId, quantity }) => ({ menuItemId, quantity })),
        tip,
      });
      cart.clear();
      onPlaced({ ...result, shownTotal: total });
    } catch (err) {
      setSubmitError(err);
      // Menu or restaurant changed (item gone, restaurant closed…): refresh
      // so the cart shows what's wrong. The cart itself is kept.
      if (err.status === 400 || err.status === 409) menu.reload();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section>
      <h1>Cart</h1>
      <div className="checkout-layout">
        <div className="card">
          <div className="checkout-restaurant">
            <h2>
              <Link to={`/restaurants/${cart.restaurant.restaurantId}`}>{restaurant?.name ?? cart.restaurant.name}</Link>
            </h2>
            <button type="button" className="link-button" onClick={cart.clear}>Empty cart</button>
          </div>

          {menu.error && (
            <Status
              error={menu.error.status === 404
                ? { message: 'This restaurant no longer exists. Empty your cart to start a new order.' }
                : menu.error}
              onRetry={menu.error.status === 404 ? undefined : menu.reload}
            />
          )}

          <ul className="cart-lines">
            {lines.map((line) => (
              <li key={line.menuItemId} className={`cart-line${line.available ? '' : ' unavailable'}`}>
                <div>
                  <div className="menu-item-name">{line.name}</div>
                  <div className="muted small">
                    {formatMoney(line.price)} each
                    {line.priceWas !== null && <> · <span className="warning-text">price changed from {formatMoney(line.priceWas)}</span></>}
                  </div>
                  {!line.available && <div className="error-text small">No longer available</div>}
                </div>
                {line.available
                  ? <QuantityStepper quantity={line.quantity} label={line.name} onChange={(n) => cart.setQuantity(line.menuItemId, n)} />
                  : <button type="button" className="secondary" onClick={() => cart.removeItem(line.menuItemId)}>Remove</button>}
                <div className="cart-line-total">{line.available ? formatMoney(line.price * line.quantity) : '—'}</div>
              </li>
            ))}
          </ul>
        </div>

        <div className="card checkout-summary">
          <h2>Order summary</h2>

          <fieldset className="tip-options">
            <legend>Tip for your driver</legend>
            <div className="segmented">
              {TIP_PERCENTS.map((p) => (
                <label key={p} className={tipChoice === String(p) ? 'selected' : undefined}>
                  <input type="radio" name="tip" value={p} checked={tipChoice === String(p)} onChange={() => setTipChoice(String(p))} />
                  {p === 0 ? 'None' : `${p}%`}
                </label>
              ))}
              <label className={tipChoice === 'custom' ? 'selected' : undefined}>
                <input type="radio" name="tip" value="custom" checked={tipChoice === 'custom'} onChange={() => setTipChoice('custom')} />
                Other
              </label>
            </div>
            {tipChoice === 'custom' && (
              <label className="field">
                <span className="sr-only">Tip amount in dollars</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={MAX_TIP}
                  step="0.01"
                  placeholder="0.00"
                  value={customTip}
                  onChange={(e) => setCustomTip(e.target.value)}
                  aria-invalid={Boolean(tipError)}
                  autoFocus
                />
              </label>
            )}
          </fieldset>

          <dl className="totals">
            <div><dt>Subtotal ({plural(payableCount, 'item')})</dt><dd>{formatMoney(subtotal)}</dd></div>
            <div><dt>Delivery fee</dt><dd>{deliveryFee === null ? '—' : formatMoney(deliveryFee)}</dd></div>
            <div><dt>Tip</dt><dd>{tipError ? '—' : formatMoney(tip)}</dd></div>
            <div className="totals-grand"><dt>Total</dt><dd>{total === null ? '—' : formatMoney(total)}</dd></div>
          </dl>

          {submitError && (
            <div className="error-box" role="alert">
              <p><strong>Your order wasn&apos;t placed.</strong> {submitError.message}</p>
              {submitError.status === 0 && <p>Your cart is saved; try again when the backend is back.</p>}
            </div>
          )}
          {blocked && menu.data && <p className={tipError ? 'error-text small' : 'muted small'}>{blocked}</p>}

          <button type="button" className="block" onClick={placeOrder} disabled={Boolean(blocked) || submitting}>
            {submitting ? 'Placing order…' : `Place order${total === null ? '' : ` · ${formatMoney(total)}`}`}
          </button>
          <p className="muted small">Prices are confirmed when the order is placed.</p>
        </div>
      </div>
    </section>
  );
}

function Confirmation({ order, trackingEventLogged, shownTotal }) {
  return (
    <section className="confirmation">
      <div className="card">
        <p className="confirmation-check" aria-hidden="true">✓</p>
        <h1>Order placed</h1>
        <p>
          Order <strong>#{order.orderId}</strong> from <strong>{order.restaurant.name}</strong> was placed{' '}
          {formatDateTime(order.placedAt)}. The restaurant will start preparing it soon.
        </p>

        {shownTotal !== null && Math.abs(shownTotal - order.total) >= 0.005 && (
          <p className="notice-inline warning">
            A price changed while you were checking out. You were charged the current prices:
            {' '}{formatMoney(order.total)} instead of {formatMoney(shownTotal)}.
          </p>
        )}
        {!trackingEventLogged && (
          <p className="notice-inline">Your order is confirmed, but live tracking updates may be delayed.</p>
        )}

        <ul className="cart-summary-items">
          {order.items.map((i) => (
            <li key={i.menuItemId}><span>{i.quantity} × {i.name}</span><span>{formatMoney(i.lineTotal)}</span></li>
          ))}
        </ul>
        <dl className="totals">
          <div><dt>Subtotal</dt><dd>{formatMoney(order.subtotal)}</dd></div>
          <div><dt>Delivery fee</dt><dd>{formatMoney(order.deliveryFee)}</dd></div>
          <div><dt>Tip</dt><dd>{formatMoney(order.tip)}</dd></div>
          <div className="totals-grand"><dt>Total</dt><dd>{formatMoney(order.total)}</dd></div>
        </dl>

        <div className="button-row">
          <Link to={`/orders/${order.orderId}`} className="button">Track this order</Link>
          <Link to="/" className="button secondary">Back to restaurants</Link>
        </div>
      </div>
    </section>
  );
}
