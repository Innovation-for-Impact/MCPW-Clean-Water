import { useEffect, useRef } from 'react';
import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Point from '@arcgis/core/geometry/Point';
import * as geometryEngine from '@arcgis/core/geometry/geometryEngine';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import { useMapContext } from '@/context/MapContext';

const BUFFER_SYMBOL = new SimpleFillSymbol({
  color: [0, 89, 179, 0.08],
  outline: { color: [0, 89, 179, 0.35], width: 2 },
});

export default function ImpactBuffer() {
  const { state, mapViewRef, mapReady } = useMapContext();
  const layerRef = useRef<GraphicsLayer | null>(null);
  const graphicRef = useRef<Graphic | null>(null);

  // Initialize layer
  useEffect(() => {
    const view = mapViewRef.current;
    if (!view?.map) return;

    const layer = new GraphicsLayer({ title: 'Impact Buffer' });
    view.map.add(layer, 0);
    layerRef.current = layer;

    return () => {
      if (view.map) view.map.remove(layer);
      layerRef.current = null;
      graphicRef.current = null;
    };
  }, [mapViewRef, mapReady]);

  // Draw/update buffer when pin or radius changes
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    // Clear existing buffer
    if (graphicRef.current) {
      layer.remove(graphicRef.current);
      graphicRef.current = null;
    }

    if (!state.pin) return;

    const point = new Point({ longitude: state.pin.lon, latitude: state.pin.lat });
    const buffer = geometryEngine.geodesicBuffer(point, state.bufferRadiusM, 'meters');

    if (buffer && !Array.isArray(buffer)) {
      const graphic = new Graphic({ geometry: buffer, symbol: BUFFER_SYMBOL });
      layer.add(graphic);
      graphicRef.current = graphic;
    }
  }, [state.pin, state.bufferRadiusM]);

  return null;
}
