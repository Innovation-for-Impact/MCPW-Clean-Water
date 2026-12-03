// Mirrors src/services/units.py conversion factors
const TO_GALLONS: Record<string, number> = {
  gal: 1.0,
  bbl: 42.0,
  L: 0.264172,
  lb: 1 / 7.0,
};

export function convertToGallons(quantity: number, unit: string): number {
  const factor = TO_GALLONS[unit];
  if (factor === undefined) return quantity;
  return Math.round(quantity * factor * 10000) / 10000;
}
