import type { Token } from '../../../shared/api-types';
import { api } from './api';

export async function login(username: string, password: string) {
  const { access_token } = await api.post<Token>('/auth/login', { username, password });
  localStorage.setItem('token', access_token);
  try {
    const payload = JSON.parse(atob(access_token.split('.')[1]));
    return { token: access_token, role: payload.role as string };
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
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (Date.now() >= payload.exp * 1000) {
      localStorage.removeItem('token');
      return null;
    }
    return { token, role: payload.role };
  } catch {
    localStorage.removeItem('token');
    return null;
  }
}
