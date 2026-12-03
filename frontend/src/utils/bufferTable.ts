// Mirrors src/services/buffer_radius.py exactly
const BUFFER_TABLE: [number | null, number][] = [
  [1, 50],
  [10, 100],
  [50, 250],
  [100, 500],
  [500, 1000],
  [1000, 2000],
  [null, 5000],
];

export const DEFAULT_BUFFER_M = 500;

export function computeBufferRadius(quantityGallons: number | null | undefined): number {
  if (!quantityGallons || quantityGallons <= 0) return DEFAULT_BUFFER_M;
  for (const [maxGal, radius] of BUFFER_TABLE) {
    if (maxGal === null || quantityGallons <= maxGal) return radius;
  }
  return 5000;
}
