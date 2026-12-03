import { useCallback, useState } from 'react';

interface GeolocationState {
  loading: boolean;
  error: string | null;
}

export function useGeolocation(onPosition: (lat: number, lon: number) => void) {
  const [state, setState] = useState<GeolocationState>({ loading: false, error: null });

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setState({ loading: false, error: 'Geolocation is not supported by this browser.' });
      return;
    }

    setState({ loading: true, error: null });

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setState({ loading: false, error: null });
        onPosition(position.coords.latitude, position.coords.longitude);
      },
      (err) => {
        const messages: Record<number, string> = {
          1: 'Location access denied. Please enable location permissions.',
          2: 'Unable to determine your location.',
          3: 'Location request timed out.',
        };
        setState({ loading: false, error: messages[err.code] ?? 'Unknown geolocation error.' });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [onPosition]);

  return { ...state, locate };
}
