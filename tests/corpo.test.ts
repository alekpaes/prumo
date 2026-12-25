import { describe, expect, it } from 'vitest';
import { compose } from '../src/core/body/composicao';
import { bandOf, bmiRuler, fatRuler, healthyWeight, leanRuler, muscleRuler, visceralRuler, waistRuler, waterRuler } from '../src/core/body/faixas';
import { tapeCheck } from '../src/core/body/fita';
import { trend, weeklyRate } from '../src/core/body/tendencia';
import { effectiveGoal, energyPlan, planBlock, project, recommendGoal, targets } from '../src/core/plan/energia';
import type { Profile } from '../src/core/types';
import { ageOn, num, parseNum, signed, weekIndex } from '../src/core/util';

const man = { sex: 'M', age: 35, heightCm: 178, weightKg: 85, impedance: 500 } as const;
const woman = { sex: 'F', age: 30, heightCm: 165, weightKg: 65, impedance: 550 } as const;
export const profile = (over: Partial<Profile> = {}): Profile => ({
  name: 'Teste', sex: 'M', birth: '1991-05-10', heightCm: 178, goal: 'perder', pace: 'moderado', routine: 'sentado', trainingDays: 3,
  place: 'academia', level: 'iniciante', limitations: [], diet: 'onivoro', avoid: [], whey: false, meals: 5, cooking: 'pratico', conditions: [], ...over,
});

describe('composição por impedância (conferida à mão)', () => {
  it('homem de 35 anos, 178 cm, 85 kg, 500 Ω', () => {
    const c = compose(man);
    expect(c.fatKg).toBeCloseTo(21.27, 1);
    expect(c.fatPct).toBeCloseTo(25, 0);
    expect(c.waterKg).toBeCloseTo(45.18, 1);
    expect(c.muscleKg).toBeCloseTo(33.78, 1);
    expect(c.visceral).toBeCloseTo(13.3, 0);
    expect(c.bodyAge).toBe(40);
    expect(c.bmi).toBeCloseTo(26.83, 2);
  });
  it('mulher de 30 anos, 165 cm, 65 kg, 550 Ω', () => {
    const c = compose(woman);
    expect(c.fatKg).toBeCloseTo(21.1, 1);
    expect(c.waterKg).toBeCloseTo(30.61, 1);
    expect(c.muscleKg).toBeCloseTo(23.75, 1);
    expect(c.visceral).toBeCloseTo(5.45, 1);
    expect(c.bodyAge).toBe(38);
  });
  it('as partes sempre somam o peso, em qualquer corpo adulto', () => {
    for (const sex of ['M', 'F'] as const)
      for (let heightCm = 145; heightCm <= 205; heightCm += 10)
        for (let weightKg = 40; weightKg <= 180; weightKg += 10)
          for (const age of [18, 40, 75])
            for (const impedance of [undefined, 300, 500, 800]) {
              const c = compose({ sex, heightCm, weightKg, age, impedance });
              expect(c.fatKg + c.leanKg).toBeCloseTo(weightKg, 6);
              expect(c.fatPct).toBeGreaterThanOrEqual(3);
              expect(c.fatPct).toBeLessThanOrEqual(60);
              if (impedance) {
                expect(c.fatKg + c.waterKg! + c.proteinKg! + c.mineralKg!).toBeCloseTo(weightKg, 6);
                expect(c.proteinKg!).toBeGreaterThan(0);
                expect(c.muscleKg!).toBeLessThan(c.leanKg);
              }
            }
  });
  it('valores prontos têm prioridade e a falta de impedância vira estimativa', () => {
    const c = compose({ ...man, given: { fatPct: 22, waterPct: 56, visceral: 9 }, givenBy: 'balanca' });
    expect(c).toMatchObject({ method: 'balanca', fatPct: 22, visceral: 9 });
    expect(c.waterPct).toBeCloseTo(56, 6);
    const e = compose({ ...man, impedance: undefined });
    expect(e.method).toBe('estimativa');
    expect(e.muscleKg).toBeUndefined();
    expect(e.visceral).toBeUndefined();
  });
});

describe('faixas', () => {
  it('limites caem do lado certo', () => {
    expect(bandOf(fatRuler('M', 35), 19.9).label).toBe('Saudável');
    expect(bandOf(fatRuler('M', 35), 20).label).toBe('Acima do ideal');
    expect(bandOf(fatRuler('F', 30), 32.5).label).toBe('Saudável');
    expect(bandOf(bmiRuler(35), 24.95).label).toBe('Adequado');
    expect(bandOf(bmiRuler(35), 30).label).toBe('Obesidade grau 1');
    expect(bandOf(bmiRuler(65), 26).label).toBe('Adequado');
    expect(bandOf(visceralRuler, 9.9).label).toBe('Normal');
    expect(bandOf(leanRuler('F'), 14.9).label).toBe('Pouca');
    expect(bandOf(waistRuler('M'), 102).label).toBe('Risco muito aumentado');
  });
  it('toda régua tem faixas em ordem e cobre o próprio desenho', () => {
    const all = [fatRuler('M', 20), fatRuler('F', 70), leanRuler('M'), leanRuler('F'), muscleRuler('M', 50), muscleRuler('F', 20), visceralRuler, waterRuler('M'), waterRuler('F'), bmiRuler(30), bmiRuler(70), waistRuler('F')];
    for (const r of all) {
      expect(r.max).toBeGreaterThan(r.min);
      r.bands.forEach((b, i) => i && expect(b.upTo).toBeGreaterThan(r.bands[i - 1].upTo));
      expect(r.bands[0].upTo).toBeGreaterThan(r.min);
      expect(r.bands.at(-1)!.upTo).toBe(Infinity);
      if (r.bands.length > 1) expect(r.max).toBeGreaterThan(r.bands.at(-2)!.upTo);
    }
  });
  it('peso saudável', () => {
    const [a, b] = healthyWeight(178, 35);
    expect(a).toBeCloseTo(58.6, 1);
    expect(b).toBeCloseTo(78.9, 1);
  });
});

describe('fita métrica', () => {
  it('RFM e Marinha', () => {
    const t = tapeCheck('M', 178, { waistCm: 94, neckCm: 39 });
    expect(t.rfm).toBeCloseTo(26.13, 1);
    expect(t.navy).toBeCloseTo(22.23, 1); // 495 / 1,048216 − 450
    expect(t.waistHeight).toBeCloseTo(0.528, 3);
    expect(tapeCheck('F', 165, { waistCm: 78 }).navy).toBeUndefined();
    expect(tapeCheck('M', 178, {})).toEqual({});
  });
});

describe('tendência', () => {
  const day = (n: number, kg: number) => ({ at: new Date(2026, 0, 1 + n, 7).toISOString(), weightKg: kg });
  it('ritmo semanal sai da reta, não do ruído', () => {
    const ms = Array.from({ length: 28 }, (_, i) => day(i, 85 - i * 0.1 + (i % 2 ? 0.4 : -0.4)));
    const r = weeklyRate(ms, new Date(2026, 0, 28, 8))!;
    expect(r.kgPerWeek).toBeCloseTo(-0.7, 1);
    expect(weeklyRate(ms.slice(0, 3), new Date(2026, 0, 28))).toBeNull();
    expect(weeklyRate(ms.slice(-5), new Date(2026, 0, 28, 8))).toBeNull();
  });
  it('a tendência amortece um dia fora da curva', () => {
    const t = trend([day(0, 80), day(1, 80), day(2, 83)]);
    expect(t[2].trendKg).toBeGreaterThan(80);
    expect(t[2].trendKg).toBeLessThan(80.6);
  });
});

describe('energia e metas', () => {
  const c = compose(man);
  it('perder com ritmo moderado', () => {
    const p = profile();
    const e = energyPlan(p, 35, c);
    expect(e.bmr).toBe(1793); // 850 + 1112,5 − 175 + 5
    expect(e.kcal).toBeGreaterThan(1500);
    expect(e.kcal / e.tdee).toBeCloseTo(0.82, 2);
    expect(e.proteinG * 4 + e.carbG * 4 + e.fatG * 9).toBeCloseTo(e.kcal, -2);
    const t = targets(p, 35, c);
    expect(t.fatPct).toBe(17);
    expect(t.goalKg).toBeCloseTo(74, 0);
    expect(project(p, 35, c, e, t.goalKg).weeks).toBeGreaterThan(10);
  });
  it('nunca passa do piso e nunca prescreve déficit para quem não deve', () => {
    for (const sex of ['M', 'F'] as const)
      for (let weightKg = 42; weightKg <= 160; weightKg += 6)
        for (const goal of ['perder', 'recompor', 'manter', 'ganhar'] as const)
          for (const pace of ['leve', 'moderado', 'firme'] as const) {
            const heightCm = sex === 'M' ? 175 : 160;
            const b = compose({ sex, age: 45, heightCm, weightKg, impedance: 500 });
            const p = profile({ sex, heightCm, goal, pace });
            const e = energyPlan(p, 45, b, -600);
            expect(e.kcal).toBeGreaterThanOrEqual(Math.min(sex === 'M' ? 1500 : 1200, e.tdee) - 10);
            expect(e.carbG).toBeGreaterThan(80);
            expect(e.fatG).toBeGreaterThan(20);
            expect(e.proteinG).toBeGreaterThan(35);
            for (const cond of ['gestante', 'transtorno'] as const) {
              const q = { ...p, conditions: [cond] };
              expect(planBlock(q, 45)).toBe(cond);
              expect(energyPlan(q, 45, b, -600).kgPerWeek).toBeCloseTo(0, 1);
            }
          }
  });
  it('baixo peso nunca recebe plano para perder', () => {
    const thin = compose({ sex: 'F', age: 25, heightCm: 170, weightKg: 48, impedance: 600 });
    expect(energyPlan(profile({ sex: 'F', heightCm: 170, goal: 'perder' }), 25, thin).kgPerWeek).toBeGreaterThan(0);
    expect(recommendGoal('F', 25, thin).goal).toBe('ganhar');
  });
  it('doença renal não recebe déficit nem ajuste: a dieta fica com quem acompanha', () => {
    const p = profile({ conditions: ['renal'] });
    expect(effectiveGoal(p, 35, c)).toBe('manter');
    expect(energyPlan(p, 35, c, -200).kgPerWeek).toBeCloseTo(0, 1);
  });
});

describe('textos e datas', () => {
  it('números em português', () => {
    expect(num(82.44)).toBe('82,4');
    expect(num(1234.5, 0)).toBe('1.235');
    expect(num(-0.04)).toBe('0,0');
    expect(signed(-1.26)).toBe('−1,3');
    expect(signed(0.4)).toBe('+0,4');
    expect(signed(-0.01)).toBe('0,0');
    expect([parseNum('82,4'), parseNum('82.4'), parseNum('1.234,5'), parseNum(''), parseNum('abc')]).toEqual([82.4, 82.4, 1234.5, undefined, undefined]);
  });
  it('idade e dia da semana', () => {
    expect(ageOn('1991-05-10', new Date(2026, 4, 9))).toBe(34);
    expect(ageOn('1991-05-10', new Date(2026, 4, 10))).toBe(35);
    expect(weekIndex(new Date(2026, 11, 21))).toBe(0);
    expect(weekIndex(new Date(2026, 11, 27))).toBe(6);
  });
});
