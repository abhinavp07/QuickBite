import { useId, useState } from 'react';

const WORDS = ['Terrible', 'Bad', 'Okay', 'Good', 'Excellent'];

// 1-5 star picker built from radio buttons, so it works with the keyboard
// (arrow keys) and screen readers. value 0 = nothing picked.
export default function StarInput({ value, onChange, label, size = 'large', invalid = false }) {
  const name = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <fieldset className={`star-input ${size}${invalid ? ' invalid' : ''}`} onMouseLeave={() => setHover(0)}>
      <legend className="sr-only">{label}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= shown ? 'on' : undefined} onMouseEnter={() => setHover(n)}>
          <input
            type="radio"
            name={name}
            value={n}
            checked={value === n}
            onChange={() => onChange(n)}
            aria-label={`${n} star${n === 1 ? '' : 's'} (${WORDS[n - 1]})`}
          />
          ★
        </label>
      ))}
      {size === 'large' && <span className="star-input-word muted">{shown ? WORDS[shown - 1] : 'Choose a rating'}</span>}
    </fieldset>
  );
}
