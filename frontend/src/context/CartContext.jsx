// The acting customer's cart, kept in React context and saved to
// localStorage per customer (switching users switches carts).
//
// An order is for one restaurant, so the cart holds items from one
// restaurant at a time. The cart only remembers what was picked:
// menu item ids, quantities, and the name/price seen when adding (for
// display). The cart page re-reads the menu before checkout, and the
// server always charges current prices.
//
//   const cart = useCart();
//   cart.restaurant  { restaurantId, name } | null
//   cart.items       [{ menuItemId, name, price, quantity }]
//   cart.addItem(restaurant, item)  → { added: true } | { conflict: true }
//   cart.startNewCart(restaurant, item), cart.setQuantity(id, n), cart.removeItem(id), cart.clear()
import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { useActingAs } from './ActingAsContext.jsx';
import { roundCents } from '../format.js';

// Same limit the API enforces per line (POST /api/orders).
export const MAX_QUANTITY = 20;

const EMPTY_CART = { restaurant: null, items: [] };
const CartContext = createContext(null);

const storageKey = (user) => (user?.role === 'customer' ? `quickbite.cart.${user.id}` : null);

function readCart(key) {
  if (!key) return EMPTY_CART;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && Array.isArray(saved.items) && saved.items.length > 0 && saved.restaurant) return saved;
  } catch {
    // Unreadable saved cart: start empty.
  }
  return EMPTY_CART;
}

const clampQuantity = (n) => Math.max(0, Math.min(MAX_QUANTITY, Math.floor(n)));
const pickRestaurant = ({ restaurantId, name }) => ({ restaurantId, name });
const pickItem = ({ menuItemId, name, price }) => ({ menuItemId, name, price });

export function CartProvider({ children }) {
  const { user } = useActingAs();
  const key = storageKey(user);

  // The cart is stored together with the key it belongs to. When the acting
  // user changes, the other user's cart is loaded during render, so a cart is
  // never saved under the wrong customer.
  const [state, setState] = useState(() => ({ key, cart: readCart(key) }));
  let current = state;
  if (state.key !== key) {
    current = { key, cart: readCart(key) };
    setState(current);
  }
  const { cart } = current;

  useEffect(() => {
    if (!state.key) return;
    if (state.cart.items.length === 0) localStorage.removeItem(state.key);
    else localStorage.setItem(state.key, JSON.stringify(state.cart));
  }, [state]);

  const update = useCallback((change) => {
    setState((s) => {
      const next = change(s.cart);
      return { ...s, cart: next.items.length === 0 ? EMPTY_CART : next };
    });
  }, []);

  const addItem = useCallback((restaurant, item) => {
    if (cart.restaurant && cart.restaurant.restaurantId !== restaurant.restaurantId) {
      return { conflict: true };
    }
    update((c) => {
      const existing = c.items.find((i) => i.menuItemId === item.menuItemId);
      const items = existing
        ? c.items.map((i) => (i === existing ? { ...i, quantity: clampQuantity(i.quantity + 1) } : i))
        : [...c.items, { ...pickItem(item), quantity: 1 }];
      return { restaurant: pickRestaurant(restaurant), items };
    });
    return { added: true };
  }, [cart.restaurant, update]);

  const startNewCart = useCallback((restaurant, item) => {
    update(() => ({ restaurant: pickRestaurant(restaurant), items: [{ ...pickItem(item), quantity: 1 }] }));
  }, [update]);

  const setQuantity = useCallback((menuItemId, quantity) => {
    const q = clampQuantity(quantity);
    update((c) => ({
      ...c,
      items: q === 0
        ? c.items.filter((i) => i.menuItemId !== menuItemId)
        : c.items.map((i) => (i.menuItemId === menuItemId ? { ...i, quantity: q } : i)),
    }));
  }, [update]);

  const removeItem = useCallback((menuItemId) => setQuantity(menuItemId, 0), [setQuantity]);
  const clear = useCallback(() => update(() => EMPTY_CART), [update]);

  const value = useMemo(() => ({
    enabled: key !== null, // only customers have a cart
    restaurant: cart.restaurant,
    items: cart.items,
    itemCount: cart.items.reduce((n, i) => n + i.quantity, 0),
    subtotal: roundCents(cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0)),
    quantityOf: (menuItemId) => cart.items.find((i) => i.menuItemId === menuItemId)?.quantity ?? 0,
    addItem,
    startNewCart,
    setQuantity,
    removeItem,
    clear,
  }), [key, cart, addItem, startNewCart, setQuantity, removeItem, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside <CartProvider>.');
  return context;
}
