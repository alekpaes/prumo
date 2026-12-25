/** Dados fictícios para conhecer o app antes da primeira pesagem. */
import { emptyState } from './estado';
import type { AppState, Measurement } from './types';
import { addDays, dayKey, rng } from './util';

export function demoState(now: Date): AppState {
  const rand = rng(42);
  const wobble = (size: number) => (rand() + rand() - 1) * size;
  const measurements: Measurement[] = [];
  for (let ago = 63; ago >= 0; ago--) {
    if (ago > 0 && rand() < 0.35) continue;
    const week = (63 - ago) / 7;
    const day = addDays(now, -ago);
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 6, 40 + Math.floor(rand() * 30));
    if (at.getTime() > now.getTime()) at.setTime(now.getTime() - 60_000);
    const weightKg = Math.round((86.8 - 0.55 * week + wobble(0.6)) * 20) / 20;
    const impedance = Math.round(498 + 1.4 * week + wobble(5));
    measurements.push({ id: `ex-${ago}`, at: at.toISOString(), weightKg, impedance, source: 'exemplo', protocol: 'simulada' });
  }
  const tape = (ago: number, waistCm: number) => ({ id: `fx-${ago}`, date: dayKey(addDays(now, -ago)), waistCm, neckCm: 39 });
  return {
    ...emptyState(),
    demo: true,
    profile: {
      name: 'Exemplo', sex: 'M', birth: `${now.getFullYear() - 36}-03-14`, heightCm: 176, goal: 'perder', pace: 'moderado', routine: 'sentado',
      trainingDays: 3, place: 'academia', level: 'iniciante', limitations: [], diet: 'onivoro', avoid: [], whey: false, meals: 5, cooking: 'pratico', conditions: [],
    },
    measurements,
    tapes: [tape(56, 98), tape(42, 96.5), tape(28, 95), tape(14, 93.5), tape(2, 92.5)],
    workouts: [2, 4, 7, 9, 11, 14].map((ago, i) => ({ date: dayKey(addDays(now, -ago)), workoutId: `academia-${i % 3}` })),
    loads: { leg_press: 90, supino_halter: 14, remada_apoio: 35, terra_romeno: 16 },
  };
}
