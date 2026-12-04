const BASE_URL = import.meta.env.VITE_API_URL ?? '';

/** Set by AuthProvider on mount — allows apiFetch to dispatch LOGOUT on 401. */
let onUnauthorized: (() => void) | null = null;

export function setOnUnauthorized(cb: () => void) {
  onUnauthorized = cb;
}

async function request(path: string, options: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem('token');
      if (onUnauthorized) onUnauthorized();
    }
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }

  return res;
}

export const api = {
  get: <T>(path: string) => request(path).then((r) => r.json() as Promise<T>),
  getWithHeaders: <T>(path: string) =>
    request(path).then(async (r) => ({ data: (await r.json()) as T, headers: r.headers })),
  post: <T>(path: string, body: unknown) =>
    request(path, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json() as Promise<T>),
  patch: <T>(path: string, body: unknown) =>
    request(path, { method: 'PATCH', body: JSON.stringify(body) }).then((r) => r.json() as Promise<T>),
};
