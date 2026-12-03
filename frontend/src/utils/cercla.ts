// Client-side CERCLA RQ check — mirrors src/services/cercla.py
// Only the lowest RQ per category matters for the alert threshold

interface CerclaResult {
  required: boolean;
  note: string;
  substances: string[];
}

// Lowest RQ in gallons per material category (from 40 CFR 302.4)
// If a substance has no gallon equivalent (solids/gases), we use lbs converted at 7 lb/gal
const THRESHOLDS: Record<string, { gallons: number; substance: string }[]> = {
  oil_fuel: [
    { gallons: 0.14, substance: 'Gasoline' },
    { gallons: 0.14, substance: 'Petroleum oil (crude)' },
    { gallons: 0.14, substance: 'Hydraulic oil' },
    { gallons: 0.14, substance: 'Used/waste oil' },
    { gallons: 3.6, substance: 'Diesel fuel (No. 2)' },
    { gallons: 14.3, substance: 'Kerosene' },
  ],
  chemical_hazmat: [
    { gallons: 1.4, substance: 'Benzene' },
    { gallons: 1.43, substance: 'Chlorine' },
    { gallons: 1.43, substance: 'Cyanide' },
    { gallons: 13.8, substance: 'Xylene' },
    { gallons: 14.3, substance: 'Ammonia' },
    { gallons: 14.3, substance: 'Sodium hypochlorite (bleach)' },
    { gallons: 138.0, substance: 'Toluene' },
    { gallons: 142.9, substance: 'Sulfuric acid' },
    { gallons: 142.9, substance: 'Sodium hydroxide (caustic)' },
    { gallons: 714.3, substance: 'Hydrochloric acid' },
    { gallons: 757.0, substance: 'Methanol' },
  ],
};

export function checkCercla(
  materialCategory: string,
  quantityGallons: number | null,
): CerclaResult {
  if (materialCategory === 'sewage') {
    return {
      required: true,
      note: 'Sewage/sanitary overflows require notification under CWA § 311 and MDEQ Part 31 regardless of quantity.',
      substances: ['Raw sewage/sanitary overflow'],
    };
  }

  if (quantityGallons === null || quantityGallons <= 0) {
    return { required: false, note: '', substances: [] };
  }

  const entries = THRESHOLDS[materialCategory];
  if (!entries) return { required: false, note: '', substances: [] };

  const triggered = entries.filter((e) => quantityGallons >= e.gallons);
  if (triggered.length === 0) return { required: false, note: '', substances: [] };

  const names = triggered.map((t) => t.substance);
  return {
    required: true,
    note: `Reportable quantity exceeded for: ${names.join(', ')}. Contact the National Response Center at 1-800-424-8802.`,
    substances: names,
  };
}
