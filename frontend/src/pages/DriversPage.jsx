import { useSearchParams } from 'react-router';
import { useApi } from '../hooks/useApi.js';
import DateRangeFilter, { rangeFromParams, rangeQuery, withRange } from '../components/DateRangeFilter.jsx';
import Status from '../components/Status.jsx';
import { formatMoney, plural } from '../format.js';

// Sortable columns → the API's rankBy (the ranking itself is SQL RANK()).
const SORTS = {
  avgDeliveryMinutes: { label: 'Avg delivery time', direction: 'ascending', note: 'fastest first' },
  deliveries: { label: 'Deliveries', direction: 'descending', note: 'most deliveries first' },
  tips: { label: 'Tips', direction: 'descending', note: 'most tips first' },
};

const minutes = (m) => `${m.toFixed(1)} min`;

// "/drivers" — Driver Leaderboard (Dynamic Output B, Aggregation #2):
// GET /api/analytics/driver-leaderboard?days|start&end&rankBy=
// A ranked table: click a column heading to rank by it. Date range and sort
// live in the URL.
export default function DriversPage() {
  const [params, setParams] = useSearchParams();
  const range = rangeFromParams(params);
  const rankBy = SORTS[params.get('sort')] ? params.get('sort') : 'avgDeliveryMinutes';
  const board = useApi('/analytics/driver-leaderboard', { ...rangeQuery(range), rankBy });

  const update = (change) => setParams((prev) => change(new URLSearchParams(prev)), { replace: true });
  const sortBy = (key) => update((p) => { if (key === 'avgDeliveryMinutes') p.delete('sort'); else p.set('sort', key); return p; });

  const data = board.data;
  const actual = data ? { start: data.start, end: data.end } : null;
  const drivers = data?.drivers ?? [];

  const SortHeader = ({ sortKey, className }) => {
    const active = rankBy === sortKey;
    const s = SORTS[sortKey];
    return (
      <th scope="col" className={className} aria-sort={active ? s.direction : 'none'}>
        <button type="button" className={`sort-button${active ? ' active' : ''}`} onClick={() => sortBy(sortKey)} title={`Rank ${s.note}`}>
          {s.label}
          <span className="sort-arrow" aria-hidden="true">{active ? (s.direction === 'ascending' ? '▲' : '▼') : '↕'}</span>
        </button>
      </th>
    );
  };

  return (
    <section>
      <h1>Driver leaderboard</h1>
      <div className="filter-bar" role="group" aria-label="Leaderboard filters">
        <DateRangeFilter value={range} actual={actual} onChange={(r) => update((p) => withRange(p, r))} />
      </div>
      <p className="muted small">
        Delivered orders only. Delivery time is from order placed to delivered. Ranked {SORTS[rankBy].note}; tied drivers share a rank.
      </p>

      <Status loading={board.loading && !data} error={board.error} onRetry={board.reload} />
      {data && drivers.length === 0 && (
        <div className="notice"><p>No deliveries in this date range.</p></div>
      )}

      {drivers.length > 0 && (
        <div className="table-wrap card flush">
          <table className={`data-table leaderboard${board.loading ? ' stale' : ''}`}>
            <caption className="sr-only">Drivers ranked {SORTS[rankBy].note}</caption>
            <thead>
              <tr>
                <th scope="col" className="num">Rank</th>
                <th scope="col">Driver</th>
                <SortHeader sortKey="deliveries" className="num" />
                <SortHeader sortKey="avgDeliveryMinutes" className="num" />
                <SortHeader sortKey="tips" className="num" />
                <th scope="col" className="num">Avg tip</th>
                <th scope="col">Most served</th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((d) => (
                <tr key={d.driverId} className={d.rank <= 3 ? 'podium' : undefined}>
                  <td className="num"><span className="rank">{d.rank}</span></td>
                  <td>
                    {d.name}
                    {!d.isActive && <span className="badge inline-badge">Inactive</span>}
                    <div className="muted small capitalize">{d.vehicleType}</div>
                  </td>
                  <td className="num">{d.deliveries.toLocaleString('en-US')}</td>
                  <td className="num">{minutes(d.avgDeliveryMinutes)}</td>
                  <td className="num">{formatMoney(d.totalTips)}</td>
                  <td className="num">{formatMoney(d.avgTip)}</td>
                  <td title={`Delivered for ${plural(d.restaurantsServed, 'restaurant')}`}>{d.topRestaurant ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
