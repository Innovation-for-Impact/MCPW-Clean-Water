import { Link } from 'react-router-dom';
import { useMapContext } from '@/context/MapContext';

export default function Header() {
  const { state, dispatch } = useMapContext();

  return (
    <header className="header">
      <Link to="/" className="header-logo">
        <img src="/county-seal.png" alt="Macomb County Seal" className="logo-mark" />
        <div className="logo-text">
          <h1>Macomb County</h1>
          <span>Spill Response System</span>
        </div>
      </Link>
      {state.userRole && (
        <span className="user-badge">{state.userRole.toUpperCase()}</span>
      )}
      <nav className="header-nav">
        <Link to="/admin">Dashboard</Link>
        <a href="#">Help</a>
        <button
          type="button"
          className="header-nav-link"
          onClick={() => dispatch({ type: 'LOGOUT' })}
        >
          Sign Out
        </button>
      </nav>
    </header>
  );
}
