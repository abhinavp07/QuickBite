import { Link, NavLink } from 'react-router';
import { useActingAs } from '../context/ActingAsContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { ROLES } from '../roles.js';
import ActingAsSelect from './ActingAsSelect.jsx';

// Brand, the current role's links, and the "Acting as" switcher.
export default function Navbar() {
  const { user } = useActingAs();
  const cart = useCart();
  const links = user ? ROLES[user.role].nav : [];

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">QuickBite</Link>
        <nav className="nav-links" aria-label="Main">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}>
              {link.label}
              {link.to === '/cart' && cart.itemCount > 0 && (
                <span className="nav-count" aria-label={`${cart.itemCount} items`}>{cart.itemCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="navbar-right">
          {user && <span className="role-badge">{ROLES[user.role].label}</span>}
          <ActingAsSelect />
        </div>
      </div>
    </header>
  );
}
