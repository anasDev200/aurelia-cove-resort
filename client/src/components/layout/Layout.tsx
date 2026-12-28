import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth';
import { CountrySelect } from '../common/CountrySelect';
import { Footer } from './Footer';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function onLogout() {
    setSigningOut(true);
    // Leave protected pages first, otherwise they would redirect to /login?next=... as the session clears.
    navigate('/', { replace: true });
    try {
      await logout();
    } catch {
      /* local state is cleared regardless */
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header">
        <Link to="/" className="brand">Aurelia Cove</Link>
        <nav aria-label="Main" className="main-nav">
          <NavLink to="/stay">Stay</NavLink>
          <NavLink to="/experiences">Experiences</NavLink>
          <NavLink to="/faq">FAQ</NavLink>
        </nav>
        <CountrySelect />
        <nav aria-label="Account">
          {user ? (
            <>
              <Link to="/my-bookings">My bookings</Link>
              <Link to="/my-account">{user.name}</Link>
              {(user.role === 'manager' || user.role === 'admin') && <Link to="/manager/arrivals">Arrivals</Link>}
              {user.role === 'admin' && <Link to="/admin">Admin</Link>}
              <button className="link" onClick={onLogout} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/signup" className="btn small">Create account</Link>
            </>
          )}
        </nav>
      </header>
      <main id="main" className="page">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}
