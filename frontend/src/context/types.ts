import type { LookupResult } from '../../../shared/api-types';

export interface Pin {
  lat: number;
  lon: number;
  address?: string | null;
}

export interface MapState {
  pin: Pin | null;
  bufferRadiusM: number;
  lookupResult: LookupResult | null;
  activeOverlays: Set<string>;
  isAuthenticated: boolean;
  token: string | null;
  userRole: string | null;
}

export type MapAction =
  | { type: 'SET_PIN'; payload: Pin }
  | { type: 'CLEAR_PIN' }
  | { type: 'SET_BUFFER'; payload: number }
  | { type: 'SET_LOOKUP_RESULT'; payload: LookupResult }
  | { type: 'CLEAR_LOOKUP_RESULT' }
  | { type: 'TOGGLE_LAYER'; payload: string }
  | { type: 'SET_AUTH'; payload: { token: string; role: string } }
  | { type: 'LOGOUT' };
