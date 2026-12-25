/**
 * Composição corporal a partir do que a balança mede.
 *
 * Com impedância, usamos as regressões de um app para balanças OKOK (com.leaone.btcontrol.en),
 * publicadas pelo openScale. Os números ficam próximos dos do app antigo, mas não há garantia de
 * que sejam iguais. O teto original de 45% de gordura foi removido: ele escondia o progresso de
 * quem está acima.
 */
import type { GivenComposition } from '../scale/types';
import type { Sex } from '../types';
import { clamp } from '../util';

export type Method =
  /** Impedância da balança + fórmulas. */
  | 'bioimpedancia'
  /** A própria balança calculou. */
  | 'balanca'
  /** Digitado a partir de outro app ou exame. */
  | 'informado'
  /** Só peso, altura, idade e sexo. */
  | 'estimativa';

export interface BodyInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  impedance?: number;
  given?: GivenComposition;
  givenBy?: 'balanca' | 'informado';
}

export interface Composition {
  method: Method;
  weightKg: number;
  bmi: number;
  fatPct: number;
  fatKg: number;
  leanKg: number;
  /** Massa magra dividida pela altura ao quadrado: músculo sem a influência da gordura. */
  ffmi: number;
  bmr: number;
  /** Ausentes quando só há estimativa. */
  muscleKg?: number;
  musclePct?: number;
  waterKg?: number;
  waterPct?: number;
  proteinKg?: number;
  proteinPct?: number;
  mineralKg?: number;
  visceral?: number;
  bodyAge?: number;
  /** Corpo fora da faixa em que as fórmulas foram testadas: serve só para comparar consigo. */
  outOfRange?: boolean;
}

/** Mifflin-St Jeor (1990), a equação mais usada para adultos. */
export const mifflin = (sex: Sex, age: number, heightCm: number, weightKg: number): number =>
  10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'M' ? 5 : -161);

/** Gallagher e colaboradores (2000): gordura estimada por IMC, idade e sexo. */
export function gallagherFat(sex: Sex, age: number, bmi: number): number {
  const s = sex === 'M' ? 1 : 0;
  return 64.5 - 848 / bmi + 0.079 * age - 16.4 * s + 0.05 * s * age + (39 * s) / bmi;
}

function fromImpedance(sex: Sex, a: number, h: number, w: number, z: number) {
  const m = sex === 'M';
  return {
    fatKg: m ? -0.3315 * h + 0.6216 * w + 0.0183 * a + 0.0085 * z + 22.554
             : -0.3332 * h + 0.7509 * w + 0.0196 * a + 0.0072 * z + 22.7193,
    softLeanKg: m ? 0.2867 * h + 0.3894 * w - 0.0408 * a - 0.01235 * z - 15.7665
                  : 0.3186 * h + 0.1934 * w - 0.0206 * a - 0.0132 * z - 16.4556,
    skeletalKg: 0.2573 * h + 0.1745 * w - 0.0161 * a + (m ? 2.4269 : 0) - 0.017 * z - 20.2165,
    waterKg: m ? 0.0939 * h + 0.3758 * w - 0.0032 * a - 0.006925 * z + 0.097
               : 0.0877 * h + 0.2973 * w - 0.0128 * a - 0.00603 * z + 0.5175,
    visceral: m ? -0.2675 * h + 0.42 * w + 0.1462 * a + 0.0123 * z + 13.9871
                : -0.1651 * h + 0.2628 * w + 0.0649 * a + 0.0024 * z + 12.3445,
    bodyAge: m ? -0.7471 * h + 0.9161 * w + 0.4184 * a + 0.0517 * z + 54.2267
               : -1.1165 * h + 1.5784 * w + 0.4615 * a + 0.0415 * z + 83.2548,
  };
}

export function compose(i: BodyInput): Composition {
  const { sex, age, heightCm, weightKg: w } = i;
  const h2 = (heightCm / 100) ** 2;
  const bmi = w / h2;
  const bmr = Math.round(mifflin(sex, age, heightCm, w));
  const base = (method: Method, fatPct: number): Composition => {
    const fatKg = (w * fatPct) / 100;
    const leanKg = w - fatKg;
    const outOfRange = bmi < 16 || bmi > 45 || fatPct <= 3 || fatPct >= 60;
    return { method, weightKg: w, bmi, fatPct, fatKg, leanKg, ffmi: leanKg / h2, bmr, outOfRange };
  };
  /** Fecha a conta: gordura + água + proteína + minerais = peso. */
  const complete = (c: Composition, waterKg: number, mineralKg: number, muscleKg: number): Composition => {
    const water = clamp(waterKg, c.leanKg * 0.66, c.leanKg * 0.8);
    const mineral = clamp(mineralKg, c.leanKg * 0.04, c.leanKg * 0.08);
    const protein = c.leanKg - water - mineral;
    return {
      ...c,
      waterKg: water, waterPct: (water / w) * 100,
      mineralKg: mineral,
      proteinKg: protein, proteinPct: (protein / w) * 100,
      muscleKg, musclePct: (muscleKg / w) * 100,
    };
  };

  const g = i.given;
  if (g?.fatPct !== undefined) {
    const c = base(i.givenBy ?? 'informado', clamp(g.fatPct, 3, 70));
    // Proporções médias da massa magra em adultos: 73,2% de água e 6,8% de minerais.
    return {
      ...complete(
        c,
        g.waterPct !== undefined ? (g.waterPct / 100) * w : c.leanKg * 0.732,
        g.boneKg ?? c.leanKg * 0.068,
        g.musclePct !== undefined ? (g.musclePct / 100) * w : c.leanKg * (sex === 'M' ? 0.52 : 0.47),
      ),
      visceral: g.visceral,
    };
  }

  if (i.impedance !== undefined) {
    const r = fromImpedance(sex, age, heightCm, w, i.impedance);
    const c = base('bioimpedancia', clamp((r.fatKg / w) * 100, 3, 60));
    return {
      ...complete(c, r.waterKg, w - r.fatKg - r.softLeanKg, clamp(r.skeletalKg, w * 0.12, c.leanKg * 0.65)),
      visceral: clamp(r.visceral, 1, 30),
      bodyAge: Math.round(clamp(r.bodyAge, 18, 80)),
    };
  }

  return base('estimativa', clamp(gallagherFat(sex, age, bmi), 3, 60));
}

/** Margem típica (± pontos de gordura) de cada forma de medir, frente a exames de referência. */
export const FAT_MARGIN: Record<Method, number> = { bioimpedancia: 4, balanca: 4, informado: 4, estimativa: 5 };
