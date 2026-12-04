import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi } from '../hooks/useApi.js';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import RestaurantCard from '../components/RestaurantCard.jsx';
import Status from '../components/Status.jsx';
import { formatPriceTier, plural } from '../format.js';

// Price tiers allowed by the schema (CHECK price_tier BETWEEN 1 AND 4).
const PRICE_TIERS = [1, 2, 3, 4];

// "/" — restaurant search (User query #1).
// GET /api/restaurants?search=&cuisine=&priceTier= re-runs whenever a filter
// changes; typing is debounced. Filters live in the URL (?q=&cuisine=&tier=)
// so they survive going to a restaurant and coming back.
export default function RestaurantsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cuisine = params.get('cuisine') ?? '';
  const tier = params.get('tier') ?? '';

  const [text, setText] = useState(q);
  const debouncedText = useDebouncedValue(text.trim(), 300);

  const setParam = (name, value) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  };

  // Typing → URL, once typing pauses. `written` remembers what we put in the
  // URL ourselves, so a URL change from elsewhere (e.g. clicking the
  // Restaurants link, which clears the filters) can update the box instead.
  const written = useRef(q);
  useEffect(() => {
    if (debouncedText !== written.current) {
      written.current = debouncedText;
      setParam('q', debouncedText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedText]);
  useEffect(() => {
    if (q !== written.current) {
      written.current = q;
      setText(q);
    }
  }, [q]);

  const cuisines = useApi('/cuisines');
  const restaurants = useApi('/restaurants', { search: q, cuisine, priceTier: tier });
  const list = restaurants.data ?? [];
  const filtered = q || cuisine || tier;
  const searching = restaurants.loading || text.trim() !== q;

  const clearFilters = () => {
    written.current = '';
    setText('');
    setParams({}, { replace: true });
  };

  return (
    <section>
      <h1>Restaurants</h1>

      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="field grow">
          <span>Search</span>
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Restaurant or cuisine"
            maxLength={100}
          />
        </label>
        <label className="field">
          <span>Cuisine</span>
          <select value={cuisine} onChange={(e) => setParam('cuisine', e.target.value)} disabled={!cuisines.data}>
            <option value="">All cuisines</option>
            {(cuisines.data ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            {/* Keep a cuisine from the URL selectable even if it no longer exists. */}
            {cuisine && cuisines.data && !cuisines.data.includes(cuisine) && <option value={cuisine}>{cuisine}</option>}
          </select>
        </label>
        <label className="field">
          <span>Price</span>
          <select value={tier} onChange={(e) => setParam('tier', e.target.value)}>
            <option value="">Any price</option>
            {PRICE_TIERS.map((t) => <option key={t} value={t}>{formatPriceTier(t)}</option>)}
          </select>
        </label>
        {filtered && <button type="button" className="secondary" onClick={clearFilters}>Clear filters</button>}
      </form>

      {cuisines.error && <p className="error-text small">Couldn&apos;t load cuisines: {cuisines.error.message}</p>}

      <p className="muted results-count" aria-live="polite">
        {searching && restaurants.data ? 'Searching…' : restaurants.data && plural(list.length, 'restaurant')}
      </p>

      <Status
        loading={restaurants.loading && !restaurants.data}
        error={restaurants.error}
        onRetry={restaurants.reload}
      />

      {restaurants.data && list.length === 0 && !searching && (
        <div className="notice">
          <p>No restaurants match {filtered ? 'these filters' : 'yet'}.</p>
          {filtered && <button type="button" onClick={clearFilters}>Clear filters</button>}
        </div>
      )}

      {list.length > 0 && (
        <div className={`restaurant-grid${searching ? ' stale' : ''}`}>
          {list.map((r) => <RestaurantCard key={r.restaurantId} restaurant={r} />)}
        </div>
      )}
    </section>
  );
}
