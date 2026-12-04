import {
  Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import ChartTooltip from './ChartTooltip.jsx';
import { CHART, axisTick } from './theme.js';
import { formatMoney } from '../format.js';

const ROW = 34; // px per bar band
const MAX_LABEL = 28;
const shorten = (text) => (text.length > MAX_LABEL ? `${text.slice(0, MAX_LABEL - 1)}…` : text);

// Item label on the category axis: "1. Pad Thai" (tied items share a rank).
function ItemTick({ x, y, payload, items }) {
  const item = items.find((i) => i.menuItemId === payload.value);
  if (!item) return null;
  const full = `${item.rank}. ${item.name}`;
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fill={CHART.text} fontSize={13} fontFamily={CHART.font}>
      <title>{full}</title>
      {shorten(full)}
    </text>
  );
}

// Top items (Aggregation #1, RANK()): ranked horizontal bars, best seller on
// top, one hue. Bars are thin (18px) with a rounded data end and the units
// sold printed at the tip; the hovered band lifts and shows revenue too.
export function TopItemsChart({ items, showRestaurant }) {
  const height = items.length * ROW + 8;
  return (
    <div className="chart-frame" role="img" aria-label={`Top ${items.length} items by units sold. Use the Table view for exact values.`}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={items} layout="vertical" margin={{ top: 4, right: 48, bottom: 4, left: 8 }} barCategoryGap={8}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="menuItemId"
            width={200}
            tickLine={false}
            axisLine={{ stroke: CHART.axis }}
            interval={0}
            tick={(props) => <ItemTick {...props} items={items} />}
          />
          <Tooltip
            cursor={{ fill: CHART.hoverWash }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const it = payload[0].payload;
              return (
                <ChartTooltip
                  heading={showRestaurant ? `${it.name} · ${it.restaurantName}` : it.name}
                  rows={[
                    { value: it.unitsSold.toLocaleString('en-US'), label: 'units sold' },
                    { value: formatMoney(it.revenue), label: `revenue (#${it.revenueRank})` },
                    { value: it.orders.toLocaleString('en-US'), label: 'orders' },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="unitsSold" fill={CHART.series} barSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList
              dataKey="unitsSold"
              position="right"
              offset={8}
              formatter={(v) => v.toLocaleString('en-US')}
              style={{ ...axisTick, fill: CHART.text }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TopItemsTable({ items, showRestaurant }) {
  return (
    <div className="table-scroll">
      <table className="data-table compact">
        <thead>
          <tr>
            <th scope="col" className="num">Rank</th>
            <th scope="col">Item</th>
            {showRestaurant && <th scope="col">Restaurant</th>}
            <th scope="col">Category</th>
            <th scope="col" className="num">Units sold</th>
            <th scope="col" className="num">Revenue</th>
            <th scope="col" className="num">Revenue rank</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.menuItemId}>
              <td className="num">{it.rank}</td>
              <td>{it.name}</td>
              {showRestaurant && <td>{it.restaurantName}</td>}
              <td>{it.category}</td>
              <td className="num">{it.unitsSold.toLocaleString('en-US')}</td>
              <td className="num">{formatMoney(it.revenue)}</td>
              <td className="num">{it.revenueRank}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
