import { useEffect, useState } from 'react';
import { formatRange } from '../charts/theme.js';

export const RANGE_PRESETS = [7, 30, 90];
const MAX_RANGE_DAYS = 731; // the analytics API's limit (two years)

// Reads the range from URL params: ?days=7, or ?start=…&end=… for a custom
// range. Nothing set = the default last 30 days.
export function rangeFromParams(params) {
  const start = params.get('start');
  const end = params.get('end');
  if (start && end) return { start, end };
  const days = Number(params.get('days'));
  return { days: RANGE_PRESETS.includes(days) ? days : 30 };
}

// The query the analytics API takes for a range.
export const rangeQuery = (range) => (range.start ? { start: range.start, end: range.end } : { days: range.days });

// Writes a range into URL params (keeping the others).
export function withRange(params, range) {
  const next = new URLSearchParams(params);
  next.delete('days'); next.delete('start'); next.delete('end');
  if (range.start) { next.set('start', range.start); next.set('end', range.end); } else if (range.days !== 30) next.set('days', range.days);
  return next;
}

// Preset buttons (7 / 30 / 90 days) and a custom from–to range.
//   value:  { days } | { start, end }
//   actual: { start, end } the API reported for the current range, shown as
//           text and used to prefill the custom inputs.
export default function DateRangeFilter({ value, actual, onChange }) {
  const custom = Boolean(value.start);
  const [draft, setDraft] = useState({ start: value.start ?? '', end: value.end ?? '' });
  const [error, setError] = useState(null);

  // Keep the inputs in step when the range changes from outside (presets, back button).
  useEffect(() => {
    if (value.start) setDraft({ start: value.start, end: value.end });
  }, [value.start, value.end]);

  const pickCustom = () => {
    const from = actual ?? draft;
    if (from.start && from.end) onChange({ start: from.start, end: from.end });
  };
  const edit = (field) => (e) => {
    const next = { ...draft, [field]: e.target.value };
    setDraft(next);
    if (!next.start || !next.end) { setError('Choose both dates.'); return; }
    if (next.start > next.end) { setError('The start date must be on or before the end date.'); return; }
    if ((Date.parse(next.end) - Date.parse(next.start)) / 86_400_000 + 1 > MAX_RANGE_DAYS) {
      setError('Choose a range of at most two years.');
      return;
    }
    setError(null);
    onChange(next);
  };

  return (
    <div className="range-filter">
      <span className="filter-label">Date range</span>
      <div className="segmented-buttons" role="group" aria-label="Date range">
        {RANGE_PRESETS.map((d) => (
          <button key={d} type="button" aria-pressed={!custom && value.days === d} onClick={() => { setError(null); onChange({ days: d }); }}>
            {d} days
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={pickCustom} disabled={!custom && !actual}>Custom</button>
      </div>
      {custom ? (
        <div className="custom-range">
          <input type="date" aria-label="Start date" value={draft.start} onChange={edit('start')} aria-invalid={Boolean(error)} />
          <span className="muted">to</span>
          <input type="date" aria-label="End date" value={draft.end} onChange={edit('end')} aria-invalid={Boolean(error)} />
        </div>
      ) : (
        actual && <span className="muted small range-text">{formatRange(actual.start, actual.end)}</span>
      )}
      {error && <span className="error-text small" role="alert">{error}</span>}
    </div>
  );
}
