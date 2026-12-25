import type { GivenComposition, Protocol } from './scale/types';
import type { LearnedFormat } from './scale/aprender';

export type Sex = 'M' | 'F';
export type Goal = 'perder' | 'recompor' | 'manter' | 'ganhar';
export type Pace = 'leve' | 'moderado' | 'firme';
export type Routine = 'sentado' | 'misto' | 'em_pe' | 'pesado';
export type Place = 'academia' | 'casa' | 'caminhada';
export type Level = 'iniciante' | 'intermediario';
export type Limitation = 'joelho' | 'lombar' | 'ombro';
export type Diet = 'onivoro' | 'vegetariano' | 'vegano';
export type Avoid = 'lactose' | 'gluten' | 'ovo' | 'peixe' | 'porco' | 'castanhas' | 'soja';
export type Condition =
  | 'marcapasso'
  | 'gestante'
  | 'diabetes'
  | 'renal'
  | 'coracao'
  | 'transtorno';

export interface Profile {
  name: string;
  sex: Sex;
  /** AAAA-MM-DD */
  birth: string;
  heightCm: number;
  goal: Goal;
  targetKg?: number;
  pace: Pace;
  routine: Routine;
  trainingDays: number;
  place: Place;
  level: Level;
  limitations: Limitation[];
  diet: Diet;
  avoid: Avoid[];
  whey: boolean;
  meals: 3 | 4 | 5 | 6;
  /** pratico: o jantar rende o almoço do dia seguinte e os lanches se repetem. */
  cooking: 'pratico' | 'variado';
  conditions: Condition[];
}

export interface Measurement {
  id: string;
  /** Data e hora em ISO. */
  at: string;
  weightKg: number;
  impedance?: number;
  /** Composição que veio pronta: da própria balança ou digitada a partir de outro app. */
  given?: GivenComposition;
  source: 'balanca' | 'manual' | 'importado' | 'exemplo';
  protocol?: Protocol;
}

export interface Tape {
  id: string;
  /** AAAA-MM-DD */
  date: string;
  waistCm?: number;
  hipCm?: number;
  neckCm?: number;
}

export interface PairedScale {
  key: string;
  deviceId: string;
  name?: string;
  protocol: Protocol;
}

export type Adherence = 'quase_sempre' | 'metade' | 'pouco';

export interface Review {
  id: string;
  date: string;
  adherence: Adherence;
  /** Ajuste acumulado de calorias depois desta revisão. */
  kcalAdjust: number;
  summary: string;
}

/** Trocas feitas pela pessoa no cardápio, por dia (0 = segunda) e refeição. */
export interface MenuEdits {
  /** Muda a cada "gerar outro cardápio". */
  seed: number;
  templates: Record<string, string>;
  foods: Record<string, string>;
}

export interface AppState {
  version: 1;
  profile: Profile | null;
  measurements: Measurement[];
  tapes: Tape[];
  reviews: Review[];
  menu: MenuEdits;
  /** "AAAA-MM-DD|refeição" marcadas como feitas. */
  eaten: string[];
  /** Treinos concluídos. */
  workouts: { date: string; workoutId: string }[];
  /** Última carga usada por exercício, em kg. */
  loads: Record<string, number>;
  /** Trocas na ficha: "treino|exercício original" → exercício escolhido. */
  exerciseSwaps: Record<string, string>;
  scale: PairedScale | null;
  learned: LearnedFormat[];
  reminder: { on: boolean; hour: number; minute: number };
  demo: boolean;
}
