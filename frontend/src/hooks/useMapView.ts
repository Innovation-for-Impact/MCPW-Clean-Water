import { useEffect, useRef } from 'react';
import MapView from '@arcgis/core/views/MapView';
import ArcMap from '@arcgis/core/Map';
import esriConfig from '@arcgis/core/config';

export function useMapView(containerRef: React.RefObject<HTMLDivElement | null>) {
  const viewRef = useRef<MapView | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || initializedRef.current) return;
    initializedRef.current = true;

    const apiKey = import.meta.env.VITE_ARCGIS_API_KEY;
    if (apiKey) {
      esriConfig.apiKey = apiKey;
    }

    // Use API-key basemap if available, otherwise fall back to free 'streets' basemap
    const basemap = apiKey ? 'arcgis/streets' : 'streets';
    const map = new ArcMap({ basemap });
    const view = new MapView({
      container: containerRef.current,
      map,
      center: [-82.93, 42.65],
      zoom: 11,
      constraints: { minZoom: 9, maxZoom: 19 },
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
      initializedRef.current = false;
    };
  }, [containerRef]);

  return viewRef;
}
