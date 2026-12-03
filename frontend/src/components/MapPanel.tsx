import { useEffect, useRef } from 'react';
import { useMapView } from '@/hooks/useMapView';
import { useMapContext } from '@/context/MapContext';
import LayerToggle from '@/components/LayerToggle';
import CoordinateDisplay from '@/components/CoordinateDisplay';

export default function MapPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useMapView(containerRef);
  const { state, mapViewRef, setMapReady } = useMapContext();

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    mapViewRef.current = view;

    view.when(() => {
      setMapReady(true);
    });

    return () => {
      mapViewRef.current = null;
      setMapReady(false);
    };
  }, [viewRef, mapViewRef, setMapReady]);

  return (
    <div className="map-container">
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {state.pin && (
        <div className="map-info-panel">
          <CoordinateDisplay />
        </div>
      )}
      <div className="map-layers-panel">
        <LayerToggle />
      </div>
    </div>
  );
}
