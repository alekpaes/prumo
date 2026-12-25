/** Nota de 0 a 100, com a conta aberta. É um resumo para acompanhar, não um índice médico. */
import type { Composition } from '../body/composicao';
import { fatLimits, healthyWeight } from '../body/faixas';
import type { Profile } from '../types';
import { clamp, num } from '../util';

export interface ScorePart {
  label: string;
  /** De 0 a 1. */
  level: number;
  points: number;
  max: number;
  why: string;
}
export interface Score {
  total: number;
  parts: ScorePart[];
}

/** 1 dentro de [a, b], caindo em linha reta até 0 nas distâncias dadas. */
const within = (v: number, a: number, b: number, below: number, above: number): number =>
  v < a ? clamp(1 - (a - v) / below, 0, 1) : v > b ? clamp(1 - (v - b) / above, 0, 1) : 1;

export function score(p: Profile, age: number, c: Composition, waistCm?: number): Score {
  const [low, over] = fatLimits(p.sex, age);
  const minLean = p.sex === 'M' ? 17 : 15;
  const [a, b] = healthyWeight(p.heightCm, age);
  const raw: Omit<ScorePart, 'points'>[] = [
    {
      label: 'Gordura corporal', max: 40, level: within(c.fatPct, low, over, 6, 15),
      why: `${num(c.fatPct)}% (saudável: de ${low}% a ${over}%)`,
    },
    {
      label: 'Massa magra', max: 25, level: clamp(0.55 + ((c.ffmi - minLean) / 3) * 0.45, 0.1, 1),
      why: `${num(c.ffmi)} kg/m² (nota cheia a partir de ${minLean + 3})`,
    },
    {
      label: 'IMC', max: 10, level: within(c.weightKg, a, b, a * 0.2, b * 0.5),
      why: `${num(c.bmi)} (peso de ${num(a, 0)} a ${num(b, 0)} kg para a sua altura)`,
    },
  ];
  if (waistCm) {
    const ratio = waistCm / p.heightCm;
    raw.push({ label: 'Cintura', max: 25, level: within(ratio, 0.38, 0.5, 0.1, 0.18), why: `${num(ratio, 2)} da altura (ideal: até 0,50)` });
  } else if (c.visceral !== undefined) {
    raw.push({ label: 'Gordura visceral', max: 25, level: within(c.visceral, 0, 9.5, 1, 12), why: `índice ${num(c.visceral, 0)} (normal: até 9)` });
  }
  const max = raw.reduce((s, x) => s + x.max, 0);
  const parts = raw.map((x) => ({ ...x, max: (x.max / max) * 100, points: (x.level * x.max * 100) / max }));
  return { total: Math.round(parts.reduce((s, x) => s + x.points, 0)), parts };
}

export const scoreLabel = (total: number): string =>
  total >= 85 ? 'Ótima' : total >= 70 ? 'Boa' : total >= 50 ? 'Dá para melhorar' : 'Precisa de atenção';
