import { useState, type FormEvent } from 'react';
import { useMapContext } from '@/context/MapContext';
import { parseCoordinate, isInMacombBounds } from '@/utils/coordinates';

export default function CoordinateInput() {
  const { dispatch, mapViewRef } = useMapContext();
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [warning, setWarning] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setWarning(null);

    const parsedLat = parseCoordinate(lat);
    const parsedLon = parseCoordinate(lon);

    if (parsedLat === null || parsedLon === null) {
      setWarning('Enter valid decimal coordinates.');
      return;
    }

    if (!isInMacombBounds(parsedLat, parsedLon)) {
      setWarning('Coordinates are outside Macomb County.');
    }

    dispatch({ type: 'SET_PIN', payload: { lat: parsedLat, lon: parsedLon } });

    const view = mapViewRef.current;
    if (view) {
      view.goTo({ center: [parsedLon, parsedLat], zoom: 14 }, { duration: 500 });
    }

    setLat('');
    setLon('');
  }

  return (
    <form className="coord-input" onSubmit={handleSubmit}>
      <div className="coord-input-row">
        <label htmlFor="lat-input">Lat</label>
        <input
          id="lat-input"
          type="text"
          inputMode="decimal"
          placeholder="42.6123"
          value={lat}
          onChange={(e) => setLat(e.target.value)}
        />
      </div>
      <div className="coord-input-row">
        <label htmlFor="lon-input">Lon</label>
        <input
          id="lon-input"
          type="text"
          inputMode="decimal"
          placeholder="-82.9456"
          value={lon}
          onChange={(e) => setLon(e.target.value)}
        />
      </div>
      <button type="submit" className="btn btn-secondary btn-sm">Go to Location</button>
      {warning && <div className="coord-warning">{warning}</div>}
    </form>
  );
}
