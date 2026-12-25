/** Calorias, macronutrientes, meta de peso e projeção. */
import { fatLimits, healthyWeight } from '../body/faixas';
import { mifflin, type Composition } from '../body/composicao';
import type { Goal, Pace, Profile, Routine } from '../types';
import { clamp, roundTo } from '../util';

const ROUTINE_PAL: Record<Routine, number> = { sentado: 1.35, misto: 1.45, em_pe: 1.6, pesado: 1.75 };
/** Cada hora semanal de treino moderado soma cerca de 0,03 ao fator de atividade. */
const PAL_PER_TRAINING_DAY = 0.027;

export const activityFactor = (p: Pick<Profile, 'routine' | 'trainingDays'>): number =>
  ROUTINE_PAL[p.routine] + PAL_PER_TRAINING_DAY * p.trainingDays;

const DELTA: Record<Goal, Record<Pace, number>> = {
  perder: { leve: -0.12, moderado: -0.18, firme: -0.24 },
  recompor: { leve: -0.05, moderado: -0.08, firme: -0.12 },
  manter: { leve: 0, moderado: 0, firme: 0 },
  ganhar: { leve: 0.06, moderado: 0.1, firme: 0.14 },
};

/** Situações em que o app não deve prescrever déficit nem dieta por conta própria. */
export type Block = 'gestante' | 'transtorno' | 'menor';
export function planBlock(p: Profile, age: number): Block | null {
  if (age < 18) return 'menor';
  if (p.conditions.includes('gestante')) return 'gestante';
  if (p.conditions.includes('transtorno')) return 'transtorno';
  return null;
}

/**
 * Na doença renal, proteína, potássio, fósforo, sódio e até a água mudam conforme o estágio. Um
 * cardápio pronto pode fazer mal, então o app não monta dieta nem meta de calorias.
 */
export const canPlanDiet = (p: Pick<Profile, 'conditions'>): boolean => !p.conditions.includes('renal');

/** O objetivo que vale de fato: abaixo do peso, ninguém emagrece, mesmo que tenha escolhido isso. */
export function effectiveGoal(p: Profile, age: number, c: Composition): Goal {
  if (planBlock(p, age) || !canPlanDiet(p)) return 'manter';
  return c.bmi < 18.5 ? 'ganhar' : p.goal;
}

export interface Targets {
  /** Gordura pretendida, em %, dentro da faixa saudável. */
  fatPct: number;
  /** Peso final sugerido, preservando a massa magra atual. */
  suggestedKg: number;
  /** Peso final em uso: o escolhido pela pessoa ou o sugerido. */
  goalKg: number;
  /** Primeira parada: 5% do peso, quando a perda total é maior que isso. */
  firstKg?: number;
  healthyKg: [number, number];
}

export function targets(p: Profile, age: number, c: Composition): Targets {
  const [low, over] = fatLimits(p.sex, age);
  const fatPct = Math.round(low + 0.75 * (over - low));
  const healthyKg = healthyWeight(p.heightCm, age);
  const goal = effectiveGoal(p, age, c);
  let suggested: number;
  if (goal === 'manter') suggested = c.weightKg;
  else if (goal === 'ganhar') suggested = Math.max(c.weightKg * 1.04, healthyKg[0] + 1);
  else {
    // Parte do peso perdido é massa magra (cerca de 20%, mesmo com treino).
    const f = fatPct / 100;
    const byFat = c.fatPct > fatPct ? (c.leanKg - 0.2 * c.weightKg) / (1 - f - 0.2) : c.weightKg;
    suggested = clamp(byFat, healthyKg[0] + 1, c.weightKg);
  }
  // A meta escolhida só vale se apontar para o mesmo lado do objetivo efetivo.
  const chosen = p.targetKg !== undefined && goal === p.goal ? p.targetKg : undefined;
  const goalKg = chosen ?? roundTo(suggested, 0.5);
  const loss = c.weightKg - goalKg;
  return {
    fatPct,
    suggestedKg: roundTo(suggested, 0.5),
    goalKg,
    firstKg: loss > c.weightKg * 0.07 ? roundTo(c.weightKg * 0.95, 0.5) : undefined,
    healthyKg,
  };
}

export function recommendGoal(sex: Profile['sex'], age: number, c: Composition): { goal: Goal; why: string } {
  const [low, over, high] = fatLimits(sex, age);
  const minLean = sex === 'M' ? 17 : 15;
  if (c.bmi < 18.5 || c.fatPct < low) {
    return { goal: 'ganhar', why: 'Seu peso ou sua gordura estão abaixo da faixa saudável.' };
  }
  if (c.fatPct >= high || (c.fatPct >= over && c.bmi >= 25)) {
    return { goal: 'perder', why: 'Sua gordura está acima da faixa saudável para a sua idade.' };
  }
  if (c.fatPct >= over || c.ffmi < minLean) {
    return { goal: 'recompor', why: 'Seu peso está bom, mas vale trocar gordura por músculo.' };
  }
  return { goal: 'manter', why: 'Sua composição já está na faixa saudável.' };
}

export interface EnergyPlan {
  bmr: number;
  activity: number;
  /** Gasto diário estimado. */
  tdee: number;
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
  /** Variação de peso esperada por semana. */
  kgPerWeek: number;
  /** O déficit foi reduzido para respeitar o mínimo seguro. */
  floored: boolean;
}

/** Peso usado para proteína e água: em pessoas com obesidade, desconta parte do excesso. */
export function referenceWeight(heightCm: number, weightKg: number): number {
  const at25 = 25 * (heightCm / 100) ** 2;
  return weightKg > at25 ? at25 + 0.25 * (weightKg - at25) : weightKg;
}

export const KCAL_PER_KG = 7700;

export function energyPlan(p: Profile, age: number, c: Composition, kcalAdjust = 0): EnergyPlan {
  const blocked = planBlock(p, age) !== null || !canPlanDiet(p);
  const goal = effectiveGoal(p, age, c);
  const bmr = Math.round(mifflin(p.sex, age, p.heightCm, c.weightKg));
  const activity = activityFactor(p);
  const tdee = bmr * activity;
  const floor = Math.max(p.sex === 'M' ? 1500 : 1200, bmr * 0.95);
  const wanted = tdee * (1 + DELTA[goal][p.pace]) + (blocked ? 0 : kcalAdjust);
  const kcal = roundTo(Math.max(wanted, Math.min(floor, tdee)), 10);

  const ref = referenceWeight(p.heightCm, c.weightKg);
  const perLean = goal === 'manter' ? 1.8 : goal === 'ganhar' ? 2.0 : 2.2;
  // Sem carne e sem proteína em pó, mirar no máximo tornaria o cardápio impraticável.
  const byDiet = p.whey || p.diet === 'onivoro' ? 1 : p.diet === 'vegetariano' ? 0.88 : 0.78;
  let proteinG = clamp(c.leanKg * perLean * byDiet, ref * 1.2, ref * 2.2);
  proteinG = Math.min(proteinG, (kcal * 0.35) / 4);
  let fatG = Math.max((kcal * 0.28) / 9, ref * 0.6);
  let carbG = (kcal - proteinG * 4 - fatG * 9) / 4;
  if (carbG < 110) {
    fatG = Math.max((kcal * 0.24) / 9, ref * 0.5);
    carbG = (kcal - proteinG * 4 - fatG * 9) / 4;
  }
  return {
    bmr,
    activity,
    tdee: Math.round(tdee),
    kcal,
    proteinG: Math.round(proteinG),
    carbG: Math.round(carbG),
    fatG: Math.round(fatG),
    fiberG: Math.round(clamp((kcal / 1000) * 14, 25, 38)),
    waterMl: roundTo(clamp(ref * 35, 1500, 3500), 50),
    kgPerWeek: ((kcal - tdee) * 7) / KCAL_PER_KG,
    floored: wanted < kcal - 5,
  };
}

export interface Projection {
  /** Peso esperado no fim de cada semana (posição 0 = hoje). */
  weights: number[];
  /** Semanas até a meta, ou null se passar de dois anos (ou se não há meta de peso). */
  weeks: number | null;
}

/** O gasto cai junto com o peso, então o ritmo desacelera ao longo do caminho. */
export function project(p: Profile, age: number, c: Composition, plan: EnergyPlan, goalKg: number): Projection {
  const weights = [c.weightKg];
  const down = goalKg < c.weightKg - 0.3;
  const up = goalKg > c.weightKg + 0.3;
  if ((!down && !up) || (down && plan.kgPerWeek >= -0.02) || (up && plan.kgPerWeek <= 0.02)) return { weights, weeks: null };
  const ratio = plan.kcal / plan.tdee;
  for (let week = 1; week <= 104; week++) {
    const w = weights[weights.length - 1];
    const tdee = mifflin(p.sex, age, p.heightCm, w) * plan.activity;
    const next = w + (tdee * (ratio - 1) * 7) / KCAL_PER_KG;
    weights.push(next);
    if (down ? next <= goalKg : next >= goalKg) return { weights, weeks: week };
  }
  return { weights, weeks: null };
}
