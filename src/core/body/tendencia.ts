/** O peso oscila com água e comida. A tendência mostra a direção de verdade. */
import type { Measurement } from '../types';
import { DAY } from '../util';

export interface TrendPoint {
  at: number;
  weightKg: number;
  trendKg: number;
}

/** Média móvel exponencial que respeita intervalos irregulares entre pesagens. */
export function trend(ms: Pick<Measurement, 'at' | 'weightKg'>[], tauDays = 7): TrendPoint[] {
  const pts = ms.map((m) => ({ at: Date.parse(m.at), weightKg: m.weightKg })).sort((a, b) => a.at - b.at);
  const out: TrendPoint[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (!prev) {
      out.push({ ...p, trendKg: p.weightKg });
      continue;
    }
    const days = (p.at - prev.at) / DAY;
    const k = 1 - Math.exp(-Math.max(days, 0.25) / tauDays);
    out.push({ ...p, trendKg: prev.trendKg + k * (p.weightKg - prev.trendKg) });
  }
  return out;
}

export interface Rate {
  kgPerWeek: number;
  days: number;
  count: number;
}

/** Ritmo por regressão linear nos últimos `windowDays`. Pede 7 dias e 4 pesagens no mínimo. */
export function weeklyRate(ms: Pick<Measurement, 'at' | 'weightKg'>[], now: Date, windowDays = 28): Rate | null {
  const from = now.getTime() - windowDays * DAY;
  const pts = ms
    .map((m) => ({ x: (Date.parse(m.at) - from) / DAY, y: m.weightKg }))
    .filter((p) => p.x >= 0 && p.x <= windowDays + 1);
  if (pts.length < 4) return null;
  const xs = pts.map((p) => p.x);
  const days = Math.max(...xs) - Math.min(...xs);
  if (days < 7) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / pts.length;
  const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  const sxy = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
  return { kgPerWeek: (sxy / sxx) * 7, days, count: pts.length };
}
