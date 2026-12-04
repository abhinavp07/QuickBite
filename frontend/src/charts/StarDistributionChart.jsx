import {
  Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import ChartTooltip from './ChartTooltip.jsx';
import { CHART, axisTick } from './theme.js';
import { formatCount, plural } from '../format.js';

// Star distribution (Review Insights, NoSQL access pattern 2): five bars in
// their natural order (5 stars on top), one hue, share printed at each tip.
// A visually hidden table gives screen readers the same numbers.
export default function StarDistributionChart({ distribution }) {
  const rows = [...distribution].reverse().map((d) => ({ ...d, label: `${d.stars} ★` }));
  return (
    <>
      <div className="chart-frame" aria-hidden="true">
        <ResponsiveContainer width="100%" height={rows.length * 28 + 8}>
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 0 }} barCategoryGap={6}>
            <XAxis type="number" hide domain={[0, 100]} />
            <YAxis type="category" dataKey="label" width={40} tickLine={false} axisLine={{ stroke: CHART.axis }} tick={{ ...axisTick, fill: CHART.text }} />
            <Tooltip
              cursor={{ fill: CHART.hoverWash }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload;
                return (
                  <ChartTooltip
                    heading={`${d.stars} star${d.stars === 1 ? '' : 's'}`}
                    rows={[{ value: `${d.percent}%`, label: `of reviews (${plural(d.count, 'review')})` }]}
                  />
                );
              }}
            />
            <Bar dataKey="percent" fill={CHART.series} barSize={14} radius={[0, 4, 4, 0]} isAnimationActive={false} minPointSize={0}>
              <LabelList dataKey="percent" position="right" offset={8} formatter={(v) => `${v}%`} style={{ ...axisTick, fill: CHART.text }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Rating distribution</caption>
        <thead><tr><th scope="col">Stars</th><th scope="col">Share</th><th scope="col">Reviews</th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.stars}><td>{d.stars}</td><td>{d.percent}%</td><td>{formatCount(d.count)}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
