import { useEffect, useRef } from 'react';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import { useMapContext } from '@/context/MapContext';

const HIGHLIGHT_SYMBOL = new SimpleFillSymbol({
  color: [0, 89, 179, 0.15],
  outline: { color: [0, 89, 179, 0.8], width: 3 },
});

export default function JurisdictionHighlight() {
  const { state, mapViewRef, mapReady } = useMapContext();
  const layerRef = useRef<GraphicsLayer | null>(null);

  // Initialize highlight layer
  useEffect(() => {
    const view = mapViewRef.current;
    if (!view?.map) return;

    const layer = new GraphicsLayer({ title: 'Jurisdiction Highlights' });
    view.map.add(layer);
    layerRef.current = layer;

    return () => {
      if (view.map) view.map.remove(layer);
      layerRef.current = null;
    };
  }, [mapViewRef, mapReady]);

  // Update highlights when lookup result changes
  useEffect(() => {
    const layer = layerRef.current;
    const view = mapViewRef.current;
    if (!layer || !view) return;

    layer.removeAll();

    if (!state.lookupResult?.jurisdictions?.length) return;

    const matchIds = new Set(
      state.lookupResult.jurisdictions.map((j) => j.jurisdiction_id),
    );

    // Query features from loaded GeoJSON layers
    const geojsonLayers = view.map!.layers
      .filter((l) => l instanceof GeoJSONLayer)
      .toArray() as GeoJSONLayer[];

    for (const gjLayer of geojsonLayers) {
      gjLayer
        .queryFeatures()
        .then((featureSet) => {
          for (const feature of featureSet.features) {
            const jid = feature.getAttribute('jurisdiction_id');
            if (jid && matchIds.has(jid)) {
              layer.add(
                new Graphic({
                  geometry: feature.geometry,
                  symbol: HIGHLIGHT_SYMBOL,
                }),
              );
            }
          }
        })
        .catch(() => {
          // Layer may not be loaded yet
        });
    }
  }, [state.lookupResult, mapViewRef]);

  return null;
}
