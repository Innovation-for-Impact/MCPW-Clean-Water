import { useEffect, useRef, useCallback } from 'react';
import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Point from '@arcgis/core/geometry/Point';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import SketchViewModel from '@arcgis/core/widgets/Sketch/SketchViewModel';
import { useMapContext } from '@/context/MapContext';

const PIN_SYMBOL = new SimpleMarkerSymbol({
  color: '#B33A2A',
  size: 14,
  outline: { color: '#FFFFFF', width: 2 },
});

export default function SpillPin() {
  const { state, dispatch, mapViewRef, mapReady } = useMapContext();
  const layerRef = useRef<GraphicsLayer | null>(null);
  const pinGraphicRef = useRef<Graphic | null>(null);
  const sketchRef = useRef<SketchViewModel | null>(null);
  // Track the last pin set internally (click/drag) so the sync effect skips it
  const lastInternalPin = useRef<{ lat: number; lon: number } | null>(null);

  const updatePinGraphic = useCallback((lat: number, lon: number) => {
    const layer = layerRef.current;
    if (!layer) return;

    const point = new Point({ longitude: lon, latitude: lat });

    if (pinGraphicRef.current) {
      pinGraphicRef.current.geometry = point;
    } else {
      const graphic = new Graphic({ geometry: point, symbol: PIN_SYMBOL });
      layer.add(graphic);
      pinGraphicRef.current = graphic;
    }
  }, []);

  // Initialize layer, click handler, and sketch for drag
  useEffect(() => {
    const view = mapViewRef.current;
    if (!view?.map) return;

    const layer = new GraphicsLayer({ title: 'Spill Pin' });
    view.map.add(layer);
    layerRef.current = layer;

    const sketch = new SketchViewModel({
      view,
      layer,
      pointSymbol: PIN_SYMBOL,
      updateOnGraphicClick: false,
    });
    sketchRef.current = sketch;

    // On drag complete, update pin position (ignore cancel events to avoid loops)
    const updateHandle = sketch.on('update', (event) => {
      if (event.state === 'complete') {
        const graphic = event.graphics[0];
        if (graphic) {
          const pt = graphic.geometry as Point;
          lastInternalPin.current = { lat: pt.latitude!, lon: pt.longitude! };
          dispatch({ type: 'SET_PIN', payload: { lat: pt.latitude!, lon: pt.longitude! } });
        }
      }
    });

    // Click-to-pin
    const clickHandle = view.on('click', (event) => {
      if (event.button !== 0) return;
      const lat = event.mapPoint.latitude!;
      const lon = event.mapPoint.longitude!;

      lastInternalPin.current = { lat, lon };
      dispatch({ type: 'SET_PIN', payload: { lat, lon } });
      updatePinGraphic(lat, lon);

      // Enable drag on the pin
      if (pinGraphicRef.current) {
        sketch.update(pinGraphicRef.current, { tool: 'move' });
      }
    });

    return () => {
      clickHandle.remove();
      updateHandle.remove();
      sketch.destroy();
      if (view.map) view.map.remove(layer);
      layerRef.current = null;
      pinGraphicRef.current = null;
      sketchRef.current = null;
    };
  }, [mapViewRef, mapReady, dispatch, updatePinGraphic]);

  // Sync pin from external sources (search, coordinate input, geolocation)
  useEffect(() => {
    if (!state.pin) {
      // Clear pin graphic
      if (pinGraphicRef.current && layerRef.current) {
        layerRef.current.remove(pinGraphicRef.current);
        pinGraphicRef.current = null;
      }
      lastInternalPin.current = null;
      return;
    }

    // Skip if this pin was set internally (click or drag) — already handled
    const internal = lastInternalPin.current;
    if (internal && internal.lat === state.pin.lat && internal.lon === state.pin.lon) {
      lastInternalPin.current = null;
      return;
    }

    updatePinGraphic(state.pin.lat, state.pin.lon);

    // Pan map to new pin
    const view = mapViewRef.current;
    if (view) {
      view.goTo({ center: [state.pin.lon, state.pin.lat] }, { duration: 500 });
    }

    // Enable drag
    if (pinGraphicRef.current && sketchRef.current) {
      sketchRef.current.update(pinGraphicRef.current, { tool: 'move' });
    }
  }, [state.pin, mapViewRef, mapReady, updatePinGraphic]);

  return null;
}
