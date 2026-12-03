import { useCallback } from 'react';
import { useMapContext } from '@/context/MapContext';
import { useGeolocation } from '@/hooks/useGeolocation';

export default function GeolocateButton() {
  const { dispatch, mapViewRef } = useMapContext();

  const handlePosition = useCallback(
    (lat: number, lon: number) => {
      dispatch({ type: 'SET_PIN', payload: { lat, lon } });
      const view = mapViewRef.current;
      if (view) {
        view.goTo({ center: [lon, lat], zoom: 14 }, { duration: 500 });
      }
    },
    [dispatch, mapViewRef],
  );

  const { loading, error, locate } = useGeolocation(handlePosition);

  return (
    <div className="geolocate">
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={locate}
        disabled={loading}
      >
        {loading ? 'Locating...' : 'Use My Location'}
      </button>
      {error && <div className="geolocate-error">{error}</div>}
    </div>
  );
}
