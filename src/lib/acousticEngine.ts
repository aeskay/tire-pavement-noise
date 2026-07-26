export const CENTER_FREQUENCIES = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
  800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500,
  16000, 20000,
];

export const OBSI_CENTER_FREQUENCIES = [
  400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000
];

export function calculateAWeighting(f: number): number {
  const f2 = f * f;
  const num = 12194 * 12194 * f2 * f2;
  const den1 = f2 + 20.6 * 20.6;
  const den2 = Math.sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9));
  const den3 = f2 + 12194 * 12194;
  const Ra = num / (den1 * den2 * den3);
  return 20 * Math.log10(Ra) + 2.0598;
}

export function interpolateSPL(freq: number, rawData: { f: number; spl: number }[]): number {
  // Find the exact or nearest bounding frequencies
  if (rawData.length === 0) return 0;
  
  if (freq <= rawData[0].f) return rawData[0].spl;
  if (freq >= rawData[rawData.length - 1].f) return rawData[rawData.length - 1].spl;

  let lower = rawData[0];
  let upper = rawData[rawData.length - 1];

  for (let i = 0; i < rawData.length - 1; i++) {
    if (rawData[i].f <= freq && rawData[i + 1].f >= freq) {
      lower = rawData[i];
      upper = rawData[i + 1];
      break;
    }
  }

  if (lower.f === upper.f) return lower.spl;

  // Linear interpolation on log-frequency x-axis
  const logLowerF = Math.log10(lower.f);
  const logUpperF = Math.log10(upper.f);
  const logF = Math.log10(freq);

  const t = (logF - logLowerF) / (logUpperF - logLowerF);
  return lower.spl + t * (upper.spl - lower.spl);
}

export interface BandResult {
  centerFreq: number;
  unweightedSPL: number;
  aWeighting: number;
  aWeightedSPL: number;
  energy: number;
}

export function processRTAData(
  rawData: { f: number; spl: number }[],
  range: 'obsi' | 'full' = 'obsi'
): {
  bands: BandResult[];
  overallDbA: number;
} {
  let totalEnergy = 0;
  const bands: BandResult[] = [];
  const freqs = range === 'obsi' ? OBSI_CENTER_FREQUENCIES : CENTER_FREQUENCIES;

  for (const fc of freqs) {
    const unweightedSPL = interpolateSPL(fc, rawData);
    const aWeighting = calculateAWeighting(fc);
    const aWeightedSPL = unweightedSPL + aWeighting;
    const energy = Math.pow(10, aWeightedSPL / 10);
    
    totalEnergy += energy;

    bands.push({
      centerFreq: fc,
      unweightedSPL,
      aWeighting,
      aWeightedSPL,
      energy,
    });
  }

  const overallDbA = 10 * Math.log10(totalEnergy);
  return { bands, overallDbA };
}

/**
 * Energy-average (Leq method) for combining multiple dBA readings.
 * Correct per IEC/ISO acoustics standards — arithmetic averaging is wrong for dB.
 */
export function energyAveragedDBA(levels: number[]): number {
  if (levels.length === 0) return 0;
  const linAvg = levels.reduce((sum, L) => sum + Math.pow(10, L / 10), 0) / levels.length;
  return 10 * Math.log10(linAvg);
}

export function calculatePercentile(data: number[], percentile: number): number {
  if (data.length === 0) return 0;
  const sorted = [...data].sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

export interface SPLLogResult {
  leq: number;
  lmax: number;
  lmin: number;
  l10: number;
  l90: number;
}

export function processSPLLogData(timeSeries: { time: number; lzs: number; lzsMax: number }[]): SPLLogResult {
  if (timeSeries.length === 0) return { leq: 0, lmax: 0, lmin: 0, l10: 0, l90: 0 };

  let totalEnergy = 0;
  const lzsVals: number[] = [];

  for (const row of timeSeries) {
    totalEnergy += Math.pow(10, row.lzs / 10);
    lzsVals.push(row.lzs);
  }

  const leq = 10 * Math.log10(totalEnergy / timeSeries.length);
  const lmax = Math.max(...timeSeries.map((d) => d.lzsMax));
  const lmin = Math.min(...lzsVals);
  
  // Percentiles (L10 means exceeded 10% of time, which means 90th percentile from bottom)
  const l10 = calculatePercentile(lzsVals, 90);
  const l90 = calculatePercentile(lzsVals, 10);

  return { leq, lmax, lmin, l10, l90 };
}

/**
 * Generates a unified average RTA dataset by energy-averaging the A-weighted SPL
 * across all provided files, then reversing the A-weighting to produce raw unweighted SPL.
 */
export function computeAverageRTA(files: { data: { f: number; spl: number }[] }[]): { f: number; spl: number }[] {
  if (files.length === 0) return [];
  const avgData: { f: number; spl: number }[] = [];

  for (const fc of CENTER_FREQUENCIES) {
    const aWeighting = calculateAWeighting(fc);
    let totalEnergy = 0;

    for (const file of files) {
      const unweighted = interpolateSPL(fc, file.data);
      const aWeighted = unweighted + aWeighting;
      totalEnergy += Math.pow(10, aWeighted / 10);
    }

    const avgEnergy = totalEnergy / files.length;
    const avgAWeighted = 10 * Math.log10(avgEnergy);
    const avgUnweighted = avgAWeighted - aWeighting;

    avgData.push({ f: fc, spl: avgUnweighted });
  }

  return avgData;
}
