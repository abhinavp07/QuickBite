import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import ChartTooltip from './ChartTooltip.jsx';
import { CHART, axisTick, formatDay, moneyTickFormatter } from './theme.js';
import { formatCount, formatMoney } from '../format.js';

// Revenue over time (Aggregation #2): one series, so no legend (the card
// title names it). 2px line over a 10% wash, crosshair + tooltip on hover,
// a marker only on the hovered point.
export const periodLabel = (day, groupBy) => (groupBy === 'week'
  ? `Week of ${formatDay(day, { month: 'short', day: 'numeric', year: 'numeric' })}`
  : formatDay(day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }));

export function RevenueChart({ series, groupBy }) {
  const max = Math.max(0, ...series.map((p) => p.revenue));
  return (
    <div className="chart-frame" role="img" aria-label={`Revenue by ${groupBy}, ${series.length} periods. Use the Table view for exact values.`}>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={series} margin={{ top: 12, right: 20, bottom: 4, left: 4 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis
            dataKey="periodStart"
            tickFormatter={(d) => formatDay(d)}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: CHART.axis }}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            tickFormatter={moneyTickFormatter(max)}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={68}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ stroke: CHART.axis, strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload;
              return (
                <ChartTooltip
                  heading={periodLabel(p.periodStart, groupBy)}
                  rows={[
                    { value: formatMoney(p.revenue), label: 'revenue' },
                    { value: formatCount(p.orders), label: p.orders === 1 ? 'order' : 'orders' },
                  ]}
                />
              );
            }}
          />
          <Area
            type="linear"
            dataKey="revenue"
            stroke={CHART.series}
            strokeWidth={2}
            fill={CHART.seriesWash}
            fillOpacity={1}
            dot={false}
            activeDot={{ r: 5, fill: CHART.series, stroke: CHART.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RevenueTable({ series, groupBy }) {
  return (
    <div className="table-scroll">
      <table className="data-table compact">
        <thead>
          <tr>
            <th scope="col">{groupBy === 'week' ? 'Week' : 'Day'}</th>
            <th scope="col" className="num">Revenue</th>
            <th scope="col" className="num">Orders</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.periodStart}>
              <td>{periodLabel(p.periodStart, groupBy)}</td>
              <td className="num">{formatMoney(p.revenue)}</td>
              <td className="num">{p.orders.toLocaleString('en-US')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
