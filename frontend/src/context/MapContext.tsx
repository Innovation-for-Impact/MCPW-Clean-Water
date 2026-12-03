import { createContext, useContext, useReducer, useRef, useState, useCallback, type ReactNode } from 'react';
import type MapView from '@arcgis/core/views/MapView';
import type { MapState, MapAction } from './types';
import { mapReducer, initialState } from './mapReducer';

function getInitialState(): MapState {
  const token = localStorage.getItem('token');
  if (!token) return initialState;

  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    const exp = payload.exp * 1000;
    if (Date.now() >= exp) {
      localStorage.removeItem('token');
      return initialState;
    }
    return {
      ...initialState,
      isAuthenticated: true,
      token,
      userRole: payload.role ?? null,
    };
  } catch {
    localStorage.removeItem('token');
    return initialState;
  }
}

interface MapContextValue {
  state: MapState;
  dispatch: React.Dispatch<MapAction>;
  mapViewRef: React.MutableRefObject<MapView | null>;
  mapReady: boolean;
  setMapReady: (ready: boolean) => void;
}

const MapContext = createContext<MapContextValue | null>(null);

export function MapProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(mapReducer, undefined, getInitialState);
  const mapViewRef = useRef<MapView | null>(null);
  const [mapReady, setMapReadyState] = useState(false);

  const setMapReady = useCallback((ready: boolean) => {
    setMapReadyState(ready);
  }, []);

  return (
    <MapContext.Provider value={{ state, dispatch, mapViewRef, mapReady, setMapReady }}>
      {children}
    </MapContext.Provider>
  );
}

export function useMapContext() {
  const ctx = useContext(MapContext);
  if (!ctx) throw new Error('useMapContext must be used within MapProvider');
  return ctx;
}
