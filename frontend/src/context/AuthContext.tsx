import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import type { AuthState, AuthAction } from './types';
import { setOnUnauthorized } from '../services/api';
import { parseTokenPayload } from '../utils/token';

const initialAuthState: AuthState = {
  isAuthenticated: false,
  token: null,
  userRole: null,
};

function getInitialAuthState(): AuthState {
  const token = localStorage.getItem('token');
  if (!token) return initialAuthState;

  try {
    const { role, exp } = parseTokenPayload(token);
    if (Date.now() >= exp * 1000) {
      localStorage.removeItem('token');
      return initialAuthState;
    }
    return {
      isAuthenticated: true,
      token,
      userRole: role ?? null,
    };
  } catch {
    localStorage.removeItem('token');
    return initialAuthState;
  }
}

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_AUTH':
      return {
        isAuthenticated: true,
        token: action.payload.token,
        userRole: action.payload.role,
      };
    case 'LOGOUT':
      localStorage.removeItem('token');
      return {
        isAuthenticated: false,
        token: null,
        userRole: null,
      };
    default:
      return state;
  }
}

interface AuthContextValue {
  authState: AuthState;
  authDispatch: React.Dispatch<AuthAction>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, authDispatch] = useReducer(authReducer, undefined, getInitialAuthState);

  // Wire up 401 auto-logout so apiFetch can dispatch LOGOUT
  useEffect(() => {
    setOnUnauthorized(() => authDispatch({ type: 'LOGOUT' }));
  }, [authDispatch]);

  return (
    <AuthContext.Provider value={{ authState, authDispatch }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used within AuthProvider');
  return ctx;
}
