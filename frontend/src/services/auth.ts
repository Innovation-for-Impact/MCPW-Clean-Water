import type { Token } from '../../../shared/api-types';
import { api } from './api';
import { parseTokenPayload } from '../utils/token';

export async function login(username: string, password: string) {
  const { access_token } = await api.post<Token>('/auth/login', { username, password });
  localStorage.setItem('token', access_token);
  try {
    const { role } = parseTokenPayload(access_token);
    return { token: access_token, role };
  } catch {
    localStorage.removeItem('token');
    throw new Error('Invalid token received from server');
  }
}

export function logout() {
  localStorage.removeItem('token');
}

export function getStoredAuth(): { token: string; role: string } | null {
  const token = localStorage.getItem('token');
  if (!token) return null;

  try {
    const { role, exp } = parseTokenPayload(token);
    if (Date.now() >= exp * 1000) {
      localStorage.removeItem('token');
      return null;
    }
    return { token, role };
  } catch {
    localStorage.removeItem('token');
    return null;
  }
}
