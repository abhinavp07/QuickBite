import { MAX_QUANTITY } from '../context/CartContext.jsx';

// − 2 + control. Going below 1 removes the item (onChange(0)).
export default function QuantityStepper({ quantity, onChange, label }) {
  return (
    <div className="stepper" role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" className="secondary" aria-label={`One fewer ${label}`} onClick={() => onChange(quantity - 1)}>−</button>
      <span className="stepper-value" aria-live="polite">{quantity}</span>
      <button
        type="button"
        className="secondary"
        aria-label={`One more ${label}`}
        disabled={quantity >= MAX_QUANTITY}
        onClick={() => onChange(quantity + 1)}
      >
        +
      </button>
    </div>
  );
}
