import { useActingAs } from '../context/ActingAsContext.jsx';
import { ROLES } from '../roles.js';
import Status from './Status.jsx';

// Shows its children only when acting as one of `roles`; otherwise explains
// which user type the page is for. (Not security: there is no auth.)
export default function RequireRole({ roles, children }) {
  const { user, loading, error } = useActingAs();

  if (loading) return <Status loading />;
  if (error) return <Status error={error} />;
  if (!user || !roles.includes(user.role)) {
    const names = roles.map((r) => ROLES[r].label).join(' or ');
    return (
      <div className="notice">
        <h2>This page is for {names} users</h2>
        <p>Choose a {names} in the <strong>Acting as</strong> menu at the top right.</p>
      </div>
    );
  }
  return children;
}
