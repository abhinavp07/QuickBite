import { useSearchParams } from 'react-router';
import { useActingAs } from '../context/ActingAsContext.jsx';
import { useApi } from '../hooks/useApi.js';
import DateRangeFilter, { rangeFromParams, rangeQuery, withRange } from '../components/DateRangeFilter.jsx';
import StatTile from '../components/StatTile.jsx';
import ChartCard from '../charts/ChartCard.jsx';
import { RevenueChart, RevenueTable } from '../charts/RevenueChart.jsx';
import { TopItemsChart, TopItemsTable } from '../charts/TopItemsChart.jsx';
import { formatCount, formatMoney } from '../format.js';
import { formatRange } from '../charts/theme.js';

const TOP_ITEMS = 10;

// "/dashboard" — Restaurant Sales Dashboard (Dynamic Output A):
//   GET /api/analytics/revenue    KPI tiles + revenue over time (Aggregation #2, User query #2)
//   GET /api/analytics/top-items  top 10 by units sold (3+ table op #2, Aggregation #1)
// Filters (one row, scoping everything below): restaurant, date range
// (default last 30 days), day/week. They live in the URL; any change
// re-fetches both charts. A manager sees their own restaurant; an
// administrator can pick any restaurant or all of them.
export default function DashboardPage() {
  const { user } = useActingAs();
  const [params, setParams] = useSearchParams();
  const isAdmin = user.role === 'admin';

  const restaurantId = isAdmin ? (params.get('restaurant') ?? '') : String(user.restaurantId);
  const range = rangeFromParams(params);
  const groupBy = params.get('by') === 'week' ? 'week' : 'day';

  const restaurants = useApi(isAdmin ? '/restaurants' : null);
  const filters = { restaurantId, ...rangeQuery(range) };
  const revenue = useApi('/analytics/revenue', { ...filters, groupBy });
  const top = useApi('/analytics/top-items', { ...filters, limit: TOP_ITEMS });

  const update = (change) => setParams((prev) => change(new URLSearchParams(prev)), { replace: true });
  const setParam = (name, value) => update((p) => { if (value) p.set(name, value); else p.delete(name); return p; });

  const restaurantName = isAdmin
    ? (restaurants.data?.find((r) => String(r.restaurantId) === restaurantId)?.name ?? (restaurantId ? '…' : 'All restaurants'))
    : user.restaurantName;
  const actual = revenue.data ? { start: revenue.data.start, end: revenue.data.end } : null;
  const totals = revenue.data?.totals;
  const noSales = totals && totals.orders === 0;

  return (
    <section className="dashboard">
      <h1>Sales dashboard — {restaurantName}</h1>

      <div className="filter-bar" role="group" aria-label="Dashboard filters">
        <label className="filter">
          <span className="filter-label">Restaurant</span>
          {isAdmin ? (
            <select value={restaurantId} onChange={(e) => setParam('restaurant', e.target.value)} disabled={!restaurants.data}>
              <option value="">All restaurants</option>
              {(restaurants.data ?? []).map((r) => <option key={r.restaurantId} value={r.restaurantId}>{r.name}</option>)}
            </select>
          ) : (
            <select value={restaurantId} disabled aria-describedby="own-restaurant-note">
              <option value={restaurantId}>{user.restaurantName}</option>
            </select>
          )}
        </label>
        <DateRangeFilter value={range} actual={actual} onChange={(r) => update((p) => withRange(p, r))} />
        <div className="filter">
          <span className="filter-label">Group by</span>
          <div className="segmented-buttons" role="group" aria-label="Group revenue by">
            <button type="button" aria-pressed={groupBy === 'day'} onClick={() => setParam('by', '')}>Day</button>
            <button type="button" aria-pressed={groupBy === 'week'} onClick={() => setParam('by', 'week')}>Week</button>
          </div>
        </div>
      </div>
      {!isAdmin && <p id="own-restaurant-note" className="muted small">Managers see their own restaurant&apos;s sales.</p>}
      {restaurants.error && <p className="error-text small">Couldn&apos;t load restaurants: {restaurants.error.message}</p>}

      <div className={`kpi-row${revenue.loading && totals ? ' stale' : ''}`} aria-live="polite">
        <StatTile label="Revenue" value={totals ? formatMoney(totals.revenue) : '—'} />
        <StatTile label="Orders" value={totals ? formatCount(totals.orders) : '—'} />
        <StatTile label="Avg order value" value={totals && totals.orders > 0 ? formatMoney(totals.avgOrderValue) : '—'} />
      </div>
      <p className="muted small kpi-note">
        Delivered orders only. Revenue is food sales (subtotal), not delivery fees or tips.
      </p>

      <div className="dashboard-charts">
        <ChartCard
          title="Revenue over time"
          subtitle={`${groupBy === 'week' ? 'Weekly' : 'Daily'} revenue${actual ? `, ${formatRange(actual.start, actual.end)}` : ''}`}
          loading={revenue.loading && !revenue.data}
          error={revenue.error}
          onRetry={revenue.reload}
          stale={revenue.loading}
          empty={noSales ? 'No delivered orders in this date range.' : null}
          chart={() => <RevenueChart series={revenue.data.series} groupBy={groupBy} />}
          table={() => <RevenueTable series={revenue.data.series} groupBy={groupBy} />}
        />
        <ChartCard
          title={`Top ${TOP_ITEMS} items`}
          subtitle="By units sold; tied items share a rank"
          loading={top.loading && !top.data}
          error={top.error}
          onRetry={top.reload}
          stale={top.loading}
          empty={top.data && top.data.items.length === 0 ? 'No items sold in this date range.' : null}
          chart={() => <TopItemsChart items={top.data.items} showRestaurant={!restaurantId} />}
          table={() => <TopItemsTable items={top.data.items} showRestaurant={!restaurantId} />}
        />
      </div>
    </section>
  );
}
