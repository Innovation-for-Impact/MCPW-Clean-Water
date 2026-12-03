import { useEffect, useRef } from 'react';
import Search from '@arcgis/core/widgets/Search';
import Point from '@arcgis/core/geometry/Point';
import { useMapContext } from '@/context/MapContext';

export default function SearchWidget() {
  const { dispatch, mapViewRef, mapReady } = useMapContext();
  const widgetRef = useRef<Search | null>(null);

  useEffect(() => {
    const view = mapViewRef.current;
    if (!view || widgetRef.current) return;

    const search = new Search({
      view,
      popupEnabled: false,
      resultGraphicEnabled: false,
      locationEnabled: false,
    });

    // Bias results toward Macomb County after view is ready
    view.when(() => {
      search.sources.forEach((source) => {
        const src = source as unknown as Record<string, unknown>;
        if ('countryCode' in source) {
          src.countryCode = 'US';
        }
      });
    });

    view.ui.add(search, 'top-right');
    widgetRef.current = search;

    const handle = search.on('search-complete', (event) => {
      const result = event.results?.[0]?.results?.[0];
      if (!result) return;

      const point = result.feature?.geometry as Point | undefined;
      if (point && point.latitude != null && point.longitude != null) {
        dispatch({
          type: 'SET_PIN',
          payload: {
            lat: point.latitude,
            lon: point.longitude,
            address: result.name ?? null,
          },
        });
      }
    });

    return () => {
      handle.remove();
      if (widgetRef.current) {
        view.ui.remove(widgetRef.current);
        widgetRef.current.destroy();
        widgetRef.current = null;
      }
    };
  }, [mapViewRef, mapReady, dispatch]);

  return null;
}
