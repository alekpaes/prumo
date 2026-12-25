/** Faixas de referência. Cada uma cita a origem no texto mostrado no app. */
import type { Sex } from '../types';

export type Tone = 'baixo' | 'bom' | 'atencao' | 'alerta';
export interface Band {
  /** Limite superior, exclusivo. A última faixa vai até o fim da régua. */
  upTo: number;
  label: string;
  tone: Tone;
}
export interface Ruler {
  min: number;
  max: number;
  bands: Band[];
  source: string;
}

export const bandOf = (r: Ruler, v: number): Band => r.bands.find((b) => v < b.upTo) ?? r.bands[r.bands.length - 1];

const ruler = (min: number, max: number, source: string, bands: [number, string, Tone][]): Ruler => ({
  min, max, source, bands: bands.map(([upTo, label, tone]) => ({ upTo, label, tone })),
});

const ageBand = (age: number): 0 | 1 | 2 => (age < 40 ? 0 : age < 60 ? 1 : 2);

/** Limites [início do saudável, início de acima, início de alta]. */
export function fatLimits(sex: Sex, age: number): [number, number, number] {
  const table: Record<Sex, [number, number, number][]> = {
    M: [[8, 20, 25], [11, 22, 28], [13, 25, 30]],
    F: [[21, 33, 39], [23, 34, 40], [24, 36, 42]],
  };
  return table[sex][ageBand(age)];
}

export function fatRuler(sex: Sex, age: number): Ruler {
  const [low, over, high] = fatLimits(sex, age);
  return ruler(Math.max(0, low - 8), high + 15, 'Gallagher et al., 2000', [
    [low, 'Abaixo do saudável', 'baixo'], [over, 'Saudável', 'bom'], [high, 'Acima do ideal', 'atencao'], [Infinity, 'Alta', 'alerta'],
  ]);
}

/** Índice de massa magra (kg/m²). Limites baixos: consenso ESPEN de 2015. */
export function leanRuler(sex: Sex): Ruler {
  const [low, mid, high, max] = sex === 'M' ? [17, 20, 23, 27] : [15, 17, 20, 24];
  return ruler(low - 4, max, 'ESPEN, 2015 (limite inferior)', [
    [low, 'Pouca', 'atencao'], [mid, 'Adequada', 'bom'], [high, 'Boa', 'bom'], [Infinity, 'Muito boa', 'bom'],
  ]);
}

/** Músculo esquelético em % do peso: tabela dos aparelhos Omron, comum em consultórios. */
export function muscleRuler(sex: Sex, age: number): Ruler {
  const table: Record<Sex, [number, number, number][]> = {
    M: [[33.3, 39.4, 44.1], [33.1, 39.2, 43.9], [32.9, 39, 43.7]],
    F: [[24.3, 30.4, 35.4], [24.1, 30.2, 35.2], [23.9, 30, 35]],
  };
  const [a, b, c] = table[sex][ageBand(age)];
  return ruler(a - 10, c + 6, 'Tabela Omron por sexo e idade', [
    [a, 'Baixo', 'atencao'], [b, 'Normal', 'bom'], [c, 'Alto', 'bom'], [Infinity, 'Muito alto', 'bom'],
  ]);
}

export const visceralRuler: Ruler = ruler(1, 20, 'Escala usada por Omron e balanças similares', [
  [10, 'Normal', 'bom'], [15, 'Alta', 'atencao'], [Infinity, 'Muito alta', 'alerta'],
]);

export function waterRuler(sex: Sex): Ruler {
  const [a, b] = sex === 'M' ? [50, 65] : [45, 60];
  return ruler(a - 12, b + 8, 'Faixa usual para adultos (Tanita)', [
    [a, 'Baixa', 'atencao'], [b, 'Normal', 'bom'], [Infinity, 'Alta', 'baixo'],
  ]);
}

export const proteinRuler: Ruler = ruler(10, 26, 'Faixa usual das balanças de bioimpedância', [
  [16, 'Baixa', 'atencao'], [20, 'Normal', 'bom'], [Infinity, 'Alta', 'bom'],
]);

export function bmiRuler(age: number): Ruler {
  // A partir dos 60 anos, o Ministério da Saúde usa os cortes de Lipschitz (1994).
  if (age >= 60) {
    return ruler(16, 38, 'Lipschitz, 1994 (60 anos ou mais)', [
      [22, 'Baixo peso', 'baixo'], [27.001, 'Adequado', 'bom'], [Infinity, 'Sobrepeso', 'atencao'],
    ]);
  }
  return ruler(15, 42, 'Organização Mundial da Saúde', [
    [18.5, 'Baixo peso', 'baixo'], [25, 'Adequado', 'bom'], [30, 'Sobrepeso', 'atencao'],
    [35, 'Obesidade grau 1', 'alerta'], [40, 'Obesidade grau 2', 'alerta'], [Infinity, 'Obesidade grau 3', 'alerta'],
  ]);
}

export function healthyWeight(heightCm: number, age: number): [number, number] {
  const h2 = (heightCm / 100) ** 2;
  return age >= 60 ? [22 * h2, 27 * h2] : [18.5 * h2, 24.9 * h2];
}

export function waistRuler(sex: Sex): Ruler {
  const [a, b] = sex === 'M' ? [94, 102] : [80, 88];
  return ruler(a - 24, b + 28, 'Organização Mundial da Saúde', [
    [a, 'Baixo risco', 'bom'], [b, 'Risco aumentado', 'atencao'], [Infinity, 'Risco muito aumentado', 'alerta'],
  ]);
}

export const waistHeightRuler: Ruler = ruler(0.35, 0.75, 'NICE, 2022', [
  [0.4, 'Baixa', 'baixo'], [0.5, 'Saudável', 'bom'], [0.6, 'Risco aumentado', 'atencao'], [Infinity, 'Risco alto', 'alerta'],
]);
