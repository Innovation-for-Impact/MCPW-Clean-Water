import { Link } from 'react-router-dom';
import { useAuthContext } from '@/context/AuthContext';

export default function Header() {
  const { authState, authDispatch } = useAuthContext();

  return (
    <header className="header">
      <Link to="/" className="header-logo">
        <img src={`${import.meta.env.BASE_URL}county-seal.png`} alt="Macomb County Seal" className="logo-mark" />
        <div className="logo-text">
          <h1>Macomb County</h1>
          <span>Spill Response System</span>
        </div>
      </Link>
      {authState.userRole && (
        <span className="user-badge">{authState.userRole.toUpperCase()}</span>
      )}
      <nav className="header-nav">
        <Link to="/admin">Dashboard</Link>
        <a href="#">Help</a>
        <button
          type="button"
          className="header-nav-link"
          onClick={() => authDispatch({ type: 'LOGOUT' })}
        >
          Sign Out
        </button>
      </nav>
    </header>
  );
}
