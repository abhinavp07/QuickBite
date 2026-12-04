import { useNavigate } from 'react-router';
import { useActingAs } from '../context/ActingAsContext.jsx';
import { ROLES } from '../roles.js';

// The "Acting as" dropdown: users grouped by role. Switching to a different
// role goes to that role's first page.
export default function ActingAsSelect() {
  const { user, usersByRole, setActingAs, loading, error, reload } = useActingAs();
  const navigate = useNavigate();

  if (loading) return <span className="acting-as muted">Loading users…</span>;
  if (error) {
    return (
      <span className="acting-as error-text">
        Couldn't load users. <button type="button" className="link-button" onClick={reload}>Retry</button>
      </span>
    );
  }

  const handleChange = (event) => {
    const key = event.target.value;
    const next = usersByRole.flatMap((g) => g.users).find((u) => u.key === key);
    setActingAs(key);
    if (next && next.role !== user?.role) navigate(ROLES[next.role].nav[0].to);
  };

  return (
    <label className="acting-as">
      <span className="acting-as-label">Acting as</span>
      <select value={user?.key ?? ''} onChange={handleChange}>
        {usersByRole.map(({ role, users }) => (
          users.length > 0 && (
            <optgroup key={role} label={ROLES[role].group}>
              {users.map((u) => (
                <option key={u.key} value={u.key}>
                  {u.restaurantName ? `${u.name} — ${u.restaurantName}` : u.name}
                </option>
              ))}
            </optgroup>
          )
        ))}
      </select>
    </label>
  );
}
