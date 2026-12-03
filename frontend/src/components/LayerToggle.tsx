import { useEffect, useRef, useState, useCallback } from 'react';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import SimpleRenderer from '@arcgis/core/renderers/SimpleRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import { useMapContext } from '@/context/MapContext';
import { api } from '@/services/api';

interface LayerInfo {
  name: string;
  count: number;
}

const LAYER_RENDERERS: Record<string, SimpleRenderer> = {
  municipality: new SimpleRenderer({
    symbol: new SimpleFillSymbol({
      color: [26, 122, 58, 0.06],
      outline: { color: [26, 122, 58, 0.3], width: 1.5, style: 'dash' },
    }),
  }),
  subwatershed: new SimpleRenderer({
    symbol: new SimpleFillSymbol({
      color: [184, 134, 11, 0.06],
      outline: { color: [184, 134, 11, 0.3], width: 1.5, style: 'dash' },
    }),
  }),
  shoreline: new SimpleRenderer({
    symbol: new SimpleFillSymbol({
      color: [26, 90, 138, 0.06],
      outline: { color: [26, 90, 138, 0.3], width: 1.5, style: 'dash' },
    }),
  }),
  county: new SimpleRenderer({
    symbol: new SimpleFillSymbol({
      color: [90, 58, 122, 0.06],
      outline: { color: [90, 58, 122, 0.3], width: 1.5, style: 'dash' },
    }),
  }),
  waterways: new SimpleRenderer({
    symbol: new SimpleLineSymbol({
      color: [0, 89, 179, 0.6],
      width: 1.5,
    }),
  }),
};

const LAYER_LABELS: Record<string, string> = {
  municipality: 'Municipalities',
  subwatershed: 'Subwatersheds',
  shoreline: 'Shoreline',
  county: 'County Boundary',
  waterways: 'Waterways',
};

export default function LayerToggle() {
  const { state, dispatch, mapViewRef } = useMapContext();
  const [layers, setLayers] = useState<LayerInfo[]>([]);
  const layerCacheRef = useRef<Map<string, GeoJSONLayer>>(new Map());
  const blobUrlsRef = useRef<Map<string, string>>(new Map());

  // Fetch available layers on mount
  useEffect(() => {
    api.get<{ layers: LayerInfo[] }>('/layers/jurisdictions')
      .then((data) => {
        setLayers([...data.layers, { name: 'waterways', count: 0 }]);
      })
      .catch(() => {
        // Backend not running — show default layers
        setLayers([
          { name: 'municipality', count: 0 },
          { name: 'shoreline', count: 0 },
          { name: 'county', count: 0 },
          { name: 'subwatershed', count: 0 },
          { name: 'waterways', count: 0 },
        ]);
      });
  }, []);

  const loadLayer = useCallback(
    async (name: string) => {
      const view = mapViewRef.current;
      if (!view) return;

      // Already loaded — just show it
      const cached = layerCacheRef.current.get(name);
      if (cached) {
        cached.visible = true;
        if (!view.map!.layers.includes(cached)) {
          view.map!.add(cached, 0);
        }
        return;
      }

      try {
        let geojson: unknown;
        if (name === 'waterways') {
          geojson = await api.get('/layers/waterways?named_only=true&limit=1000');
        } else {
          geojson = await api.get(`/layers/jurisdictions/${name}`);
        }

        const blob = new Blob([JSON.stringify(geojson)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        blobUrlsRef.current.set(name, url);

        const layer = new GeoJSONLayer({
          url,
          title: LAYER_LABELS[name] ?? name,
          renderer: LAYER_RENDERERS[name],
        });

        layerCacheRef.current.set(name, layer);
        view.map!.add(layer, 0);
      } catch (err) {
        console.error(`Failed to load layer ${name}:`, err);
      }
    },
    [mapViewRef],
  );

  const hideLayer = useCallback((name: string) => {
    const cached = layerCacheRef.current.get(name);
    if (cached) {
      cached.visible = false;
    }
  }, []);

  // Sync active overlays with map layers
  useEffect(() => {
    for (const name of state.activeOverlays) {
      loadLayer(name);
    }
    for (const [name] of layerCacheRef.current) {
      if (!state.activeOverlays.has(name)) {
        hideLayer(name);
      }
    }
  }, [state.activeOverlays, loadLayer, hideLayer]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      for (const url of blobUrlsRef.current.values()) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  function handleToggle(name: string) {
    dispatch({ type: 'TOGGLE_LAYER', payload: name });
  }

  return (
    <div className="layer-toggle">
      {layers.map((layer) => (
        <label key={layer.name} className="layer-toggle-item">
          <input
            type="checkbox"
            checked={state.activeOverlays.has(layer.name)}
            onChange={() => handleToggle(layer.name)}
          />
          <span>{LAYER_LABELS[layer.name] ?? layer.name}</span>
          {layer.count > 0 && <span className="layer-count">({layer.count})</span>}
        </label>
      ))}
    </div>
  );
}
