import { statusLabel, statusTone } from '../orderStatus.js';

export default function StatusBadge({ status }) {
  return <span className={`status-badge tone-${statusTone(status)}`}>{statusLabel(status)}</span>;
}
