import { emptyState } from '../src/core/estado';
import type { AppState, Measurement, Profile } from '../src/core/types';

export const NOW = new Date(2026, 5, 15, 9);
export const person = (over: Partial<Profile> = {}): Profile => ({
  name: 'Teste', sex: 'M', birth: '1991-05-10', heightCm: 178, goal: 'perder', pace: 'moderado', routine: 'sentado', trainingDays: 3,
  place: 'academia', level: 'iniciante', limitations: [], diet: 'onivoro', avoid: [], whey: false, meals: 5, cooking: 'pratico', conditions: [], ...over,
});
/** Pesagens diárias terminando em NOW, com `perWeek` kg por semana. */
export function daily(days: number, endKg: number, perWeek: number, impedance?: number | ((ago: number) => number)): Measurement[] {
  return Array.from({ length: days }, (_, i) => {
    const ago = days - 1 - i;
    return {
      id: `d${ago}`, at: new Date(2026, 5, 15 - ago, 7).toISOString(), weightKg: endKg - (perWeek / 7) * ago,
      impedance: typeof impedance === 'function' ? impedance(ago) : impedance, source: 'balanca' as const,
    };
  });
}
export const state = (over: Partial<AppState> = {}): AppState => ({ ...emptyState(), profile: person(), ...over });
