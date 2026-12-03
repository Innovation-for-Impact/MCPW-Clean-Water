import { useMapContext } from '@/context/MapContext';
import { formatCoordinate } from '@/utils/coordinates';

export default function CoordinateDisplay() {
  const { state } = useMapContext();

  if (!state.pin) {
    return <div className="coord-display coord-empty">No location selected</div>;
  }

  return (
    <div className="coord-display">
      <div className="coord-row">
        <span className="coord-label">Lat</span>
        <span className="coord-value">{formatCoordinate(state.pin.lat)}</span>
      </div>
      <div className="coord-row">
        <span className="coord-label">Lon</span>
        <span className="coord-value">{formatCoordinate(state.pin.lon)}</span>
      </div>
      {state.pin.address && (
        <div className="coord-address">{state.pin.address}</div>
      )}
    </div>
  );
}
