import type { MapState, MapAction } from './types';

export const DEFAULT_BUFFER_M = 500;

export const initialState: MapState = {
  pin: null,
  bufferRadiusM: DEFAULT_BUFFER_M,
  lookupResult: null,
  activeOverlays: new Set(['municipality']),
  isAuthenticated: false,
  token: null,
  userRole: null,
};

export function mapReducer(state: MapState, action: MapAction): MapState {
  switch (action.type) {
    case 'SET_PIN':
      return {
        ...state,
        pin: action.payload,
        lookupResult: null, // stale when pin moves
      };
    case 'CLEAR_PIN':
      return {
        ...state,
        pin: null,
        lookupResult: null,
      };
    case 'SET_BUFFER':
      return { ...state, bufferRadiusM: action.payload };
    case 'SET_LOOKUP_RESULT':
      return { ...state, lookupResult: action.payload };
    case 'CLEAR_LOOKUP_RESULT':
      return { ...state, lookupResult: null };
    case 'TOGGLE_LAYER': {
      const next = new Set(state.activeOverlays);
      if (next.has(action.payload)) {
        next.delete(action.payload);
      } else {
        next.add(action.payload);
      }
      return { ...state, activeOverlays: next };
    }
    case 'SET_AUTH':
      return {
        ...state,
        isAuthenticated: true,
        token: action.payload.token,
        userRole: action.payload.role,
      };
    case 'LOGOUT':
      localStorage.removeItem('token');
      return {
        ...state,
        isAuthenticated: false,
        token: null,
        userRole: null,
      };
    default:
      return state;
  }
}
