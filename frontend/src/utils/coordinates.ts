// Macomb County approximate bounding box
const MACOMB_BOUNDS = {
  latMin: 42.4,
  latMax: 42.75,
  lonMin: -83.15,
  lonMax: -82.6,
};

export function isInMacombBounds(lat: number, lon: number): boolean {
  return (
    lat >= MACOMB_BOUNDS.latMin &&
    lat <= MACOMB_BOUNDS.latMax &&
    lon >= MACOMB_BOUNDS.lonMin &&
    lon <= MACOMB_BOUNDS.lonMax
  );
}

export function formatCoordinate(value: number, decimals = 6): string {
  return value.toFixed(decimals);
}

export function parseCoordinate(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}
