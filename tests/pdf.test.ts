import { describe, expect, it } from 'vitest';
import { demoState } from '../src/core/exemplo';
import { buildPdf, split } from '../src/core/io/pdf';
import { buildWeek } from '../src/core/plan/cardapio';
import { trainingPlan } from '../src/core/plan/treino';
import { overview } from '../src/core/report/relatorio';
import type { Profile } from '../src/core/types';

const now = new Date(2026, 11, 24, 9);
function pdf(change: Partial<Profile> = {}) {
  const st = demoState(now);
  st.profile = { ...st.profile!, ...change };
  const o = overview(st, now)!;
  const menu = o.limited ? [] : buildWeek(o.profile, o.energy, st.menu);
  return Buffer.from(buildPdf({ overview: o, menu, training: trainingPlan(o.profile, o.age), now }));
}
const pages = (b: Buffer) => b.toString('latin1').match(/\/Type \/Page\b/g)?.length ?? 0;

describe('PDF', () => {
  it('sai um arquivo PDF válido, com até seis páginas', () => {
    const b = pdf();
    expect(b.subarray(0, 5).toString()).toBe('%PDF-');
    expect(b.toString('latin1').trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pages(b)).toBeLessThanOrEqual(6);
  });

  it('perfis com bloqueio também geram o arquivo', () => {
    expect(pages(pdf({ conditions: ['gestante'], sex: 'F' }))).toBeGreaterThan(0);
    expect(pages(pdf({ conditions: ['transtorno'] }))).toBeGreaterThan(0);
  });

  it('divide os dias em poucas páginas e sem sobrar um dia sozinho', () => {
    expect(split([60, 60, 60, 60, 60, 60, 60], 250)).toEqual([4]);
    expect(split([65, 65, 65, 65, 65, 65, 65], 250)).toEqual([3, 5]);
    expect(split([10, 10], 250)).toEqual([]);
    expect(split([300, 300], 250)).toEqual([1]);
  });
});
