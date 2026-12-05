export const CHART = {
  series: '#257de0',
  seriesWash: 'rgba(37, 125, 224, 0.10)',
  hoverWash: 'rgba(37, 125, 224, 0.07)',
  surface: '#ffffff',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  text: '#1d2330',
  textSecondary: '#667085',
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};

export const axisTick = { fill: CHART.textSecondary, fontSize: 12, fontFamily: CHART.font };

const fullDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const compactDollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
});

export const moneyTickFormatter = (max) => (max >= 10_000
  ? (v) => compactDollars.format(v)
  : (v) => fullDollars.format(v));

// "2026-11-05" → a local Date (no time-zone shift).
export function parseDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const formatDay = (day, options = { month: 'short', day: 'numeric' }) => parseDay(day).toLocaleDateString(undefined, options);

// "Nov 5 – Dec 4, 2026" (years shown once when they match).
export function formatRange(start, end) {
  const a = parseDay(start);
  const b = parseDay(end);
  const sameYear = a.getFullYear() === b.getFullYear();
  const left = a.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  const right = b.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${left} – ${right}`;
}
