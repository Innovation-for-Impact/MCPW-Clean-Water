import type { LookupResult } from '../../../shared/api-types';

export interface Pin {
  lat: number;
  lon: number;
  address?: string | null;
}

export interface SpillDetails {
  material: string;
  materialDetail?: string | null;
  quantity?: number | null;
  quantityUnit?: string;
  quantityGallons?: number | null;
  waterBody?: string;
  timeObserved?: string;
  reporterName?: string;
  notes?: string | null;
}

export interface MapState {
  pin: Pin | null;
  bufferRadiusM: number;
  lookupResult: LookupResult | null;
  spillDetails: SpillDetails | null;
  activeOverlays: Set<string>;
}

export type MapAction =
  | { type: 'SET_PIN'; payload: Pin }
  | { type: 'CLEAR_PIN' }
  | { type: 'SET_BUFFER'; payload: number }
  | { type: 'SET_LOOKUP_RESULT'; payload: LookupResult }
  | { type: 'CLEAR_LOOKUP_RESULT' }
  | { type: 'SET_SPILL_DETAILS'; payload: SpillDetails }
  | { type: 'TOGGLE_LAYER'; payload: string };

export interface AuthState {
  isAuthenticated: boolean;
  token: string | null;
  userRole: string | null;
}

export type AuthAction =
  | { type: 'SET_AUTH'; payload: { token: string; role: string } }
  | { type: 'LOGOUT' };
