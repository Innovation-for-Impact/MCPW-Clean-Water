import { useState, type FormEvent } from 'react';
import { login } from '@/services/auth';
import { useAuthContext } from '@/context/AuthContext';

export default function LoginForm() {
  const { authDispatch } = useAuthContext();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { token, role } = await login(username, password);
      authDispatch({ type: 'SET_AUTH', payload: { token, role } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      if (msg.includes('401')) {
        setError('Invalid username or password.');
      } else if (msg.includes('429')) {
        setError('Too many attempts. Please wait a minute.');
      } else {
        setError('Unable to connect to server.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <header className="header">
        <a href="/" className="header-logo">
          <img src={`${import.meta.env.BASE_URL}county-seal.png`} alt="Macomb County Seal" className="logo-mark" />
          <div className="logo-text">
            <h1>Macomb County</h1>
            <span>Spill Response System</span>
          </div>
        </a>
      </header>

      <div className="login-container">
        <div className="login-form-wrap">
          <h2>Sign in</h2>
          <p className="subtitle">Spill Response System</p>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="btn-login" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="login-notice">
            Authorized personnel only. Access is logged and monitored.<br />
            Contact your administrator if you need an account.
          </p>
        </div>
      </div>

      <footer className="footer" style={{ textAlign: 'center', padding: '20px 32px' }}>
        Macomb County Public Works &middot; 21777 Dunham Road, Clinton Township, MI 48036<br />
        (586) 469-5325 &nbsp;|&nbsp;
        <a href="#">macombgov.org</a> &nbsp;|&nbsp;
        <a href="#">Elected Officials</a> &nbsp;|&nbsp;
        <a href="#">Career Opportunities</a> &nbsp;|&nbsp;
        <a href="#">Contact Us</a> &nbsp;|&nbsp;
        <a href="#">Privacy Policy</a> &nbsp;|&nbsp;
        <a href="#">Accessibility</a>
      </footer>
    </div>
  );
}
