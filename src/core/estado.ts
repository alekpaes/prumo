/** Estado do app: valor inicial e leitura tolerante de dados salvos ou importados. */
import type { AppState, Measurement, Profile, Tape } from './types';

export const emptyState = (): AppState => ({
  version: 1,
  profile: null,
  measurements: [],
  tapes: [],
  reviews: [],
  menu: { seed: 1, templates: {}, foods: {} },
  eaten: [],
  workouts: [],
  loads: {},
  exerciseSwaps: {},
  scale: null,
  learned: [],
  reminder: { on: false, hour: 7, minute: 0 },
  demo: false,
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const inRange = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const oneOf = <T extends string | number>(v: unknown, all: readonly T[], fallback: T): T => (all.includes(v as T) ? (v as T) : fallback);
const subset = <T extends string>(v: unknown, all: readonly T[]): T[] => (Array.isArray(v) ? all.filter((x) => v.includes(x)) : []);

function profileFrom(v: unknown): Profile | null {
  if (!isObject(v) || (v.sex !== 'M' && v.sex !== 'F') || !inRange(v.heightCm, 100, 230)) return null;
  if (typeof v.birth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.birth)) return null;
  return {
    name: typeof v.name === 'string' ? v.name.slice(0, 40) : '',
    sex: v.sex,
    birth: v.birth,
    heightCm: v.heightCm,
    goal: oneOf(v.goal, ['perder', 'recompor', 'manter', 'ganhar'] as const, 'manter'),
    targetKg: inRange(v.targetKg, 30, 250) ? v.targetKg : undefined,
    pace: oneOf(v.pace, ['leve', 'moderado', 'firme'] as const, 'moderado'),
    routine: oneOf(v.routine, ['sentado', 'misto', 'em_pe', 'pesado'] as const, 'sentado'),
    trainingDays: inRange(v.trainingDays, 0, 6) ? Math.round(v.trainingDays) : 3,
    place: oneOf(v.place, ['academia', 'casa', 'caminhada'] as const, 'casa'),
    level: oneOf(v.level, ['iniciante', 'intermediario'] as const, 'iniciante'),
    limitations: subset(v.limitations, ['joelho', 'lombar', 'ombro'] as const),
    diet: oneOf(v.diet, ['onivoro', 'vegetariano', 'vegano'] as const, 'onivoro'),
    avoid: subset(v.avoid, ['lactose', 'gluten', 'ovo', 'peixe', 'porco', 'castanhas', 'soja'] as const),
    whey: v.whey === true,
    meals: oneOf(v.meals, [3, 4, 5, 6] as const, 5),
    cooking: oneOf(v.cooking, ['pratico', 'variado'] as const, 'pratico'),
    conditions: subset(v.conditions, ['marcapasso', 'gestante', 'diabetes', 'renal', 'coracao', 'transtorno'] as const),
  };
}

function measurementFrom(v: unknown): Measurement | null {
  if (!isObject(v) || typeof v.at !== 'string' || Number.isNaN(Date.parse(v.at)) || !inRange(v.weightKg, 5, 300)) return null;
  const g = isObject(v.given) ? v.given : {};
  const pick = (k: string, lo: number, hi: number) => (inRange(g[k], lo, hi) ? { [k]: g[k] as number } : {});
  const given = {
    ...pick('fatPct', 2, 75), ...pick('waterPct', 15, 85), ...pick('musclePct', 10, 75),
    ...pick('boneKg', 0.3, 10), ...pick('visceral', 0, 60), ...pick('bmr', 500, 5000),
  };
  return {
    id: typeof v.id === 'string' && v.id ? v.id : `${v.at}-${v.weightKg}`,
    at: v.at,
    weightKg: v.weightKg,
    impedance: inRange(v.impedance, 100, 1500) ? v.impedance : undefined,
    given: Object.keys(given).length ? given : undefined,
    source: oneOf(v.source, ['balanca', 'manual', 'importado', 'exemplo'] as const, 'importado'),
    protocol: typeof v.protocol === 'string' ? (v.protocol as Measurement['protocol']) : undefined,
  };
}

function tapeFrom(v: unknown): Tape | null {
  if (!isObject(v) || typeof v.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return null;
  const cm = (x: unknown, lo: number, hi: number) => (inRange(x, lo, hi) ? x : undefined);
  const t = { waistCm: cm(v.waistCm, 40, 220), hipCm: cm(v.hipCm, 50, 220), neckCm: cm(v.neckCm, 20, 70) };
  if (!t.waistCm && !t.hipCm && !t.neckCm) return null;
  return { id: typeof v.id === 'string' ? v.id : v.date, date: v.date, ...t };
}

function learnedFrom(v: unknown): AppState['learned'][number] | null {
  if (!isObject(v) || typeof v.deviceId !== 'string' || typeof v.source !== 'string' || (v.order !== 'be' && v.order !== 'le')) return null;
  if (!inRange(v.length, 2, 512) || !inRange(v.offset, 0, v.length - 2) || !inRange(v.perKg, 0.1, 1000)) return null;
  return { deviceId: v.deviceId, name: typeof v.name === 'string' ? v.name : undefined, source: v.source, length: v.length, offset: v.offset, order: v.order, perKg: v.perKg };
}

const each = <T>(v: unknown, read: (x: unknown) => T | null): T[] =>
  Array.isArray(v) ? v.map(read).filter((x): x is T => x !== null) : [];
const strings = (v: unknown): Record<string, string> =>
  isObject(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => typeof x[1] === 'string')) : {};

/** Lê qualquer coisa que pareça um estado do Prumo; o que estiver quebrado cai no padrão. */
export function readState(raw: unknown): AppState | null {
  if (!isObject(raw) || !('measurements' in raw || 'profile' in raw)) return null;
  const base = emptyState();
  const menu = isObject(raw.menu) ? raw.menu : {};
  const rem = isObject(raw.reminder) ? raw.reminder : {};
  return {
    ...base,
    profile: profileFrom(raw.profile),
    measurements: each(raw.measurements, measurementFrom),
    tapes: each(raw.tapes, tapeFrom),
    reviews: each(raw.reviews, (r) =>
      isObject(r) && typeof r.date === 'string' && inRange(r.kcalAdjust, -1000, 1000)
        ? { id: String(r.id ?? r.date), date: r.date, adherence: oneOf(r.adherence, ['quase_sempre', 'metade', 'pouco'] as const, 'metade'), kcalAdjust: r.kcalAdjust, summary: String(r.summary ?? '') }
        : null),
    menu: { seed: inRange(menu.seed, 0, 1e9) ? menu.seed : 1, templates: strings(menu.templates), foods: strings(menu.foods) },
    eaten: Array.isArray(raw.eaten) ? raw.eaten.filter((x): x is string => typeof x === 'string') : [],
    workouts: each(raw.workouts, (w) => (isObject(w) && typeof w.date === 'string' && typeof w.workoutId === 'string' ? { date: w.date, workoutId: w.workoutId } : null)),
    loads: isObject(raw.loads) ? Object.fromEntries(Object.entries(raw.loads).filter((x): x is [string, number] => inRange(x[1], 0, 1000))) : {},
    exerciseSwaps: strings(raw.exerciseSwaps),
    scale: isObject(raw.scale) && typeof raw.scale.key === 'string' && typeof raw.scale.deviceId === 'string'
      ? { key: raw.scale.key, deviceId: raw.scale.deviceId, name: typeof raw.scale.name === 'string' ? raw.scale.name : undefined, protocol: raw.scale.protocol as NonNullable<AppState['scale']>['protocol'] }
      : null,
    learned: each(raw.learned, learnedFrom),
    reminder: { on: rem.on === true, hour: inRange(rem.hour, 0, 23) ? rem.hour : 7, minute: inRange(rem.minute, 0, 59) ? rem.minute : 0 },
    demo: raw.demo === true,
  };
}

/** Une medidas sem duplicar: mesmo minuto e mesmo peso contam como a mesma pesagem. */
export function mergeMeasurements(current: Measurement[], incoming: Measurement[]): { all: Measurement[]; added: number } {
  const seen = new Map<number, number[]>();
  const minute = (m: Measurement) => Math.floor(Date.parse(m.at) / 60_000);
  const mark = (m: Measurement) => seen.set(minute(m), [...(seen.get(minute(m)) ?? []), m.weightKg]);
  current.forEach(mark);
  const fresh = incoming.filter((m) => {
    if (seen.get(minute(m))?.some((kg) => Math.abs(kg - m.weightKg) < 0.11)) return false;
    mark(m);
    return true;
  });
  const all = [...current, ...fresh].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { all, added: fresh.length };
}

/** Uma pesagem sem composição, repetida em seguida, dá lugar à nova. */
export function withMeasurement(before: Measurement[], next: Measurement): Measurement[] {
  const redone = (m: Measurement) => m.source === next.source && !m.impedance && !m.given && Math.abs(Date.parse(next.at) - Date.parse(m.at)) < 10 * 60_000;
  const complete = !!next.impedance || !!next.given;
  return [...(complete ? before.filter((m) => !redone(m)) : before), next];
}
