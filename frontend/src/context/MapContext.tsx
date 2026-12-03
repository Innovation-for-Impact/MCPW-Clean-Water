import { createContext, useContext, useReducer, useRef, useState, useCallback, type ReactNode } from 'react';
import type MapView from '@arcgis/core/views/MapView';
import type { MapState, MapAction } from './types';
import { mapReducer, initialState } from './mapReducer';

interface MapContextValue {
  state: MapState;
  dispatch: React.Dispatch<MapAction>;
  mapViewRef: React.MutableRefObject<MapView | null>;
  mapReady: boolean;
  setMapReady: (ready: boolean) => void;
}

const MapContext = createContext<MapContextValue | null>(null);

export function MapProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(mapReducer, initialState);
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
