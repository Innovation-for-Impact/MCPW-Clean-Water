/**
 * Mock API for demo mode (GitHub Pages).
 * Intercepts all API calls and returns realistic sample data.
 */

import type { IncidentSummary } from '../../../shared/api-types';
import {
  DEMO_CONTACTS,
  DEMO_INCIDENT_FULL,
  DEMO_INCIDENTS,
  DEMO_LOOKUP,
  DEMO_PARSE_RESULT,
  DEMO_RULES,
} from './demoData';

/** Simulate network latency */
function delay(ms = 300): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Build a fake JWT with the given role (payload is readable but not cryptographically valid). */
function fakeJwt(role: string): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: role,
      role,
      exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour
    }),
  );
  return `${header}.${payload}.demo-signature`;
}

// Mutable copy of incidents for status updates
let demoIncidents: IncidentSummary[] = [...DEMO_INCIDENTS];

type MockHandler = (path: string, body?: unknown) => Promise<{ data: unknown; headers?: Record<string, string> }>;

const routes: { method: string; pattern: RegExp; handler: MockHandler }[] = [
  // Auth
  {
    method: 'POST',
    pattern: /^\/auth\/login$/,
    handler: async (_path, body) => {
      await delay(200);
      const { username, password } = body as { username: string; password: string };
      const validUsers: Record<string, { password: string; role: string }> = {
        admin: { password: 'admin123', role: 'admin' },
        responder: { password: 'responder123', role: 'responder' },
        viewer: { password: 'viewer123', role: 'viewer' },
      };
      const user = validUsers[username];
      if (!user || user.password !== password) {
        throw new Error('API 401: Invalid credentials');
      }
      return { data: { access_token: fakeJwt(user.role), token_type: 'bearer' } };
    },
  },

  // Health
  {
    method: 'GET',
    pattern: /^\/health$/,
    handler: async () => {
      await delay(100);
      return { data: { status: 'ok', db: 'ok' } };
    },
  },

  // Incidents list
  {
    method: 'GET',
    pattern: /^\/incidents\?/,
    handler: async (path) => {
      await delay(300);
      const params = new URLSearchParams(path.split('?')[1]);
      let filtered = [...demoIncidents];
      const status = params.get('status');
      const material = params.get('material');
      if (status) filtered = filtered.filter((i) => i.status === status);
      if (material) filtered = filtered.filter((i) => i.material === material);
      const limit = parseInt(params.get('limit') || '20', 10);
      const offset = parseInt(params.get('offset') || '0', 10);
      const page = filtered.slice(offset, offset + limit);
      return {
        data: page,
        headers: { 'X-Total-Count': String(filtered.length) },
      };
    },
  },

  // Single incident
  {
    method: 'GET',
    pattern: /^\/incidents\/[\w-]+$/,
    handler: async (path) => {
      await delay(200);
      const id = path.split('/').pop();
      if (id === 'demo-001') return { data: DEMO_INCIDENT_FULL };
      // Return a generic incident for any other ID
      return { data: { ...DEMO_INCIDENT_FULL, id } };
    },
  },

  // Create incident
  {
    method: 'POST',
    pattern: /^\/incidents$/,
    handler: async (_path, body) => {
      await delay(400);
      const input = body as Record<string, unknown>;
      const newId = `demo-${String(demoIncidents.length + 1).padStart(3, '0')}`;
      const newIncident: IncidentSummary = {
        id: newId,
        water_body: (input.water_body as string) || 'unknown',
        material: (input.material as string) || 'unknown_other',
        quantity_gallons: (input.quantity_gallons as number) || null,
        status: 'open',
        reporter_name: (input.reporter_name as string) || 'Demo User',
        reporter_phone: (input.reporter_phone as string) || null,
        time_observed: (input.time_observed as string) || new Date().toISOString(),
        created_at: new Date().toISOString(),
      };
      demoIncidents = [newIncident, ...demoIncidents];
      return {
        data: {
          ...input,
          id: newId,
          status: 'open',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      };
    },
  },

  // Parse
  {
    method: 'POST',
    pattern: /^\/incidents\/parse$/,
    handler: async (_path, body) => {
      await delay(500);
      const { text } = body as { text: string };
      const lower = text.toLowerCase();
      // Return realistic parse for known test cases
      if (lower.includes('clinton river') || lower.includes('mt clemens') || lower.includes('mt. clemens')) {
        return { data: DEMO_PARSE_RESULT };
      }
      if (lower.includes('red run') || lower.includes('van dyke')) {
        return {
          data: {
            water_body: 'county_drain',
            material: lower.includes('diesel') || lower.includes('oil') ? 'oil_fuel' : 'unknown_other',
            quantity: 150,
            quantity_unit: 'gal',
            quantity_gallons: 150,
            location: { lat: 42.55, lon: -83.03 },
            address_hint: '15 Mile Rd and Van Dyke Ave, Sterling Heights',
          },
        };
      }
      // Generic: try to extract something
      return {
        data: {
          material: 'unknown_other',
          location: { lat: 42.597, lon: -82.929 },
          address_hint: 'Macomb County, MI',
        },
      };
    },
  },

  // Patch incident (status update)
  {
    method: 'PATCH',
    pattern: /^\/incidents\/[\w-]+$/,
    handler: async (path, body) => {
      await delay(300);
      const id = path.split('/').pop()!;
      const { status } = body as { status: string };
      demoIncidents = demoIncidents.map((i) => (i.id === id ? { ...i, status } : i));
      const updated = demoIncidents.find((i) => i.id === id);
      return { data: updated || { id, status } };
    },
  },

  // Lookup
  {
    method: 'POST',
    pattern: /^\/lookup$/,
    handler: async () => {
      await delay(600);
      return { data: DEMO_LOOKUP };
    },
  },

  // Contacts
  {
    method: 'GET',
    pattern: /^\/contacts/,
    handler: async () => {
      await delay(300);
      return { data: DEMO_CONTACTS };
    },
  },

  // Rules
  {
    method: 'GET',
    pattern: /^\/rules/,
    handler: async () => {
      await delay(300);
      return { data: DEMO_RULES };
    },
  },

  // Layers — return empty GeoJSON (map works without data)
  {
    method: 'GET',
    pattern: /^\/layers\//,
    handler: async () => {
      await delay(100);
      return { data: { type: 'FeatureCollection', features: [] } };
    },
  },
  {
    method: 'GET',
    pattern: /^\/layers\/jurisdictions$/,
    handler: async () => {
      await delay(100);
      return {
        data: {
          layers: [
            { name: 'municipalities', count: 41 },
            { name: 'subwatersheds', count: 21 },
            { name: 'shoreline', count: 1 },
            { name: 'county', count: 1 },
          ],
        },
      };
    },
  },
];

function findRoute(method: string, path: string) {
  // Strip query string for pattern matching on non-GET, but keep for GET
  const pathForMatch = method === 'GET' ? path : path.split('?')[0];
  return routes.find((r) => r.method === method && r.pattern.test(pathForMatch));
}

export const mockApi = {
  async get<T>(path: string): Promise<T> {
    const route = findRoute('GET', path);
    if (!route) throw new Error(`Demo: no mock for GET ${path}`);
    const { data } = await route.handler(path);
    return data as T;
  },

  async getWithHeaders<T>(path: string): Promise<{ data: T; headers: Headers }> {
    const route = findRoute('GET', path);
    if (!route) throw new Error(`Demo: no mock for GET ${path}`);
    const { data, headers: mockHeaders } = await route.handler(path);
    const h = new Headers();
    if (mockHeaders) Object.entries(mockHeaders).forEach(([k, v]) => h.set(k, v));
    return { data: data as T, headers: h };
  },

  async post<T>(path: string, body: unknown): Promise<T> {
    const route = findRoute('POST', path);
    if (!route) throw new Error(`Demo: no mock for POST ${path}`);
    const { data } = await route.handler(path, body);
    return data as T;
  },

  async patch<T>(path: string, body: unknown): Promise<T> {
    const route = findRoute('PATCH', path);
    if (!route) throw new Error(`Demo: no mock for PATCH ${path}`);
    const { data } = await route.handler(path, body);
    return data as T;
  },
};
