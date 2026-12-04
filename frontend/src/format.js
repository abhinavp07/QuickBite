// Display formatting only (no data lives here).

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const count = new Intl.NumberFormat('en-US');

export const formatMoney = (value) => money.format(Number(value ?? 0));
export const formatCount = (value) => count.format(value);

// Price tier 1-4 → "$" … "$$$$".
export const formatPriceTier = (tier) => '$'.repeat(tier);

export const formatDate = (value) => new Date(value).toLocaleDateString(undefined, {
  year: 'numeric', month: 'short', day: 'numeric',
});

export const formatDateTime = (value) => new Date(value).toLocaleString(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

// "fast-delivery" → "Fast delivery"
export const formatTag = (tag) => {
  const words = tag.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// Rounds to cents (avoids 0.1 + 0.2 style float noise in totals).
export const roundCents = (value) => Math.round(value * 100) / 100;

export const plural = (n, word, many = `${word}s`) => `${formatCount(n)} ${n === 1 ? word : many}`;

// "just now", "12 min ago", "3 h ago", or the date for anything older than a day.
export function formatAgo(value, now = Date.now()) {
  const minutes = Math.round((now - new Date(value)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return formatDateTime(value);
}
