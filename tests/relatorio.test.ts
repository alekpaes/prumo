import { describe, expect, it } from 'vitest';
import { emptyState, mergeMeasurements, readState } from '../src/core/estado';
import { demoState } from '../src/core/exemplo';
import { backupText, csvText, readBackup, readCsv } from '../src/core/io/arquivos';
import { advise, reviewIn } from '../src/core/plan/revisao';
import { alternatives, trainingPlan } from '../src/core/plan/treino';
import { bodyOf, marginText, overview } from '../src/core/report/relatorio';
import type { Condition, Goal, Limitation, Place } from '../src/core/types';
import { daily, NOW, person, state } from './apoio';

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

describe('relatório', () => {
  it('sem perfil ou sem pesagem não há relatório', () => {
    expect(overview(emptyState(), NOW)).toBeNull();
    expect(overview(state(), NOW)).toBeNull();
  });

  it('funciona em qualquer corpo, objetivo e condição, sem texto quebrado', () => {
    const conditions: Condition[][] = [[], ['marcapasso'], ['gestante'], ['diabetes', 'coracao'], ['renal'], ['transtorno']];
    for (const sex of ['M', 'F'] as const)
      for (const birth of ['2006-01-01', '1985-01-01', '1950-01-01'])
        for (const kg of [45, 60, 80, 110, 160])
          for (const goal of ['perder', 'recompor', 'manter', 'ganhar'] as Goal[])
            for (const cond of conditions)
              for (const z of [undefined, 480]) {
                const s = state({ profile: person({ sex, birth, goal, conditions: cond, heightCm: sex === 'M' ? 175 : 161 }), measurements: daily(20, kg, -0.4, z) });
                const o = overview(s, NOW)!;
                const text = strings([o.headline, o.summary, o.priorities, o.strengths, o.alerts, o.change, o.note, o.metrics, marginText(o)]).join('\n');
                if (o.body.bmi < 18.5) expect(text).not.toMatch(/ritmo seguro|na direção da sua meta|Reduzir gordura/);
                expect(text).not.toMatch(/NaN|undefined|Infinity|null kg|-\d/);
                expect(o.score.total).toBeGreaterThanOrEqual(0);
                expect(o.score.total).toBeLessThanOrEqual(100);
                expect(o.score.parts.reduce((a, x) => a + x.max, 0)).toBeCloseTo(100, 6);
                expect(o.priorities.length).toBeGreaterThanOrEqual(2);
                expect(o.priorities.length).toBeLessThanOrEqual(3);
                expect(new Set(o.priorities.map((x) => x.id)).size).toBe(o.priorities.length);
              }
  });

  it('nunca manda emagrecer quem não deve', () => {
    for (const cond of ['gestante', 'transtorno'] as Condition[]) {
      const o = overview(state({ profile: person({ conditions: [cond] }), measurements: daily(20, 95, 0, 500) }), NOW)!;
      expect(o.priorities.map((x) => x.id)).not.toContain('gordura');
      expect(JSON.stringify([o.headline, o.summary, o.priorities, o.note])).not.toMatch(/kcal|\d% /);
    }
    const thin = overview(state({ profile: person({ sex: 'F', heightCm: 170 }), measurements: daily(20, 48, 0, 600) }), NOW)!;
    expect(thin.priorities[0].id).toBe('baixo');
    expect(thin.energy.kgPerWeek).toBeGreaterThan(0);
  });

  it('avisa quem usa marca-passo e quem emagrece sem querer', () => {
    const o = overview(state({ profile: person({ goal: 'manter', conditions: ['marcapasso'] }), measurements: daily(25, 80, -0.9, 500) }), NOW)!;
    expect(o.alerts.map((a) => a.title)).toEqual(['Marca-passo ou implante eletrônico', 'Peso caindo fora do plano']);
  });

  it('separa o que foi gordura do que foi massa magra', () => {
    const o = overview(state({ measurements: daily(43, 82, -0.6, (ago) => 505 - ago * 0.1) }), NOW)!;
    expect(o.change!.weightKg).toBeCloseTo(-3.4, 1);
    expect(o.change!.fatKg + o.change!.leanKg).toBeCloseTo(o.change!.weightKg, 6);
    expect(o.change!.text).toMatch(/gordura/);
  });

  it('explica oscilação de um dia para o outro', () => {
    const ms = daily(2, 83, 0, 500);
    ms[1].weightKg = 83.9;
    expect(overview(state({ measurements: ms }), NOW)!.note).toMatch(/Subiu 0,9 kg desde ontem.*6\.900 kcal/);
  });

  it('não compara medida feita com estimativa', () => {
    const ms = daily(3, 82, -1, 500);
    ms[1].impedance = undefined;
    const fat = overview(state({ measurements: ms }), NOW)!.metrics.find((m) => m.key === 'gordura')!;
    expect(fat.sincePrevious).toBeUndefined();
    expect(fat.sinceFirst).toBeDefined();
  });
});

describe('revisão da semana', () => {
  const at = (perWeek: number, goal: Goal = 'perder', kg = 85) => overview(state({ profile: person({ goal }), measurements: daily(28, kg, perWeek, 500) }), NOW)!;
  it('ajusta só quando faz sentido', () => {
    expect(advise(at(-0.45), 'quase_sempre', 0).delta).toBe(0);
    expect(advise(at(-0.05), 'quase_sempre', 0).delta).toBe(-120);
    expect(advise(at(-0.05), 'pouco', 0).delta).toBe(0);
    expect(advise(at(-1.4), 'quase_sempre', 0).delta).toBe(150);
    expect(advise(at(-0.05), 'quase_sempre', -400).delta).toBe(0);
    expect(advise(at(0.05, 'ganhar', 65), 'quase_sempre', 0).delta).toBe(120);
    expect(advise(at(0.1, 'manter'), 'quase_sempre', 0).delta).toBe(0);
    expect(advise(at(0.4, 'manter'), 'quase_sempre', 0).delta).toBe(-100);
  });
  it('pede mais pesagens quando faltam dados e respeita bloqueios', () => {
    const few = overview(state({ measurements: daily(3, 85, 0, 500) }), NOW)!;
    expect(advise(few, 'quase_sempre', 0)).toMatchObject({ delta: 0, title: 'Ainda faltam pesagens' });
    const g = overview(state({ profile: person({ conditions: ['gestante'] }), measurements: daily(28, 85, 0, 500) }), NOW)!;
    expect(advise(g, 'quase_sempre', 0).delta).toBe(0);
  });
  it('prazo', () => {
    expect(reviewIn(state(), NOW)).toBe(14);
    expect(reviewIn(state({ measurements: daily(20, 85, 0) }), NOW)).toBe(0);
    expect(reviewIn(state({ measurements: daily(20, 85, 0), reviews: [{ id: 'a', date: '2026-06-13', adherence: 'metade', kcalAdjust: 0, summary: '' }] }), NOW)).toBe(5);
  });
});

describe('treino', () => {
  it('existe para qualquer combinação e respeita as limitações', () => {
    const all: Limitation[] = ['joelho', 'lombar', 'ombro'];
    for (const place of ['academia', 'casa', 'caminhada'] as Place[])
      for (let days = 0; days <= 6; days++)
        for (let mask = 0; mask < 8; mask++)
          for (const level of ['iniciante', 'intermediario'] as const)
            for (const age of [25, 70]) {
              const p = person({ place, trainingDays: days, level, limitations: all.filter((_, i) => mask & (1 << i)) });
              const t = trainingPlan(p, age);
              const used = t.week.filter(Boolean);
              expect(used.length).toBe(t.workouts.length);
              if (place !== 'caminhada') expect(used.length).toBe(days);
              else expect(used.length).toBeGreaterThan(0);
              for (const w of t.workouts) {
                expect(w.items.length, `${place} ${days} ${p.limitations}`).toBeGreaterThanOrEqual(4);
                expect(new Set(w.items.map((x) => x.ex.id)).size).toBe(w.items.length);
                expect(w.minutes).toBeGreaterThan(20);
                expect(w.minutes).toBeLessThan(75);
              }
              if (p.limitations.includes('joelho')) expect(JSON.stringify(t)).not.toMatch(/"(leg_press|agacho_taca|agacho_casa|avanco|degrau)"/);
              if (p.limitations.includes('ombro')) expect(JSON.stringify(t)).not.toMatch(/"(supino_halter|flexao|desenvolvimento|prancha|prancha_casa)"/);
            }
  });
  it('sugere trocas do mesmo movimento', () => {
    expect(alternatives('leg_press', person()).map((x) => x.id)).toContain('agacho_taca');
    expect(alternatives('leg_press', person({ limitations: ['joelho'] })).map((x) => x.id)).toEqual(['leg_curto']);
  });
});

describe('dados que entram e saem', () => {
  const s = state({ measurements: daily(5, 82.35, -0.7, 512), tapes: [{ id: 't', date: '2026-06-10', waistCm: 95 }], loads: { leg_press: 80 } });
  it('backup volta igual', () => {
    expect(readBackup(backupText(s, NOW))).toEqual(s);
    expect(readBackup('lixo')).toBeNull();
    expect(readBackup('{"a":1}')).toBeNull();
  });
  it('dados estragados caem no padrão sem derrubar o app', () => {
    const r = readState({ profile: { sex: 'X' }, measurements: [{ at: 'ontem', weightKg: 80 }, { at: NOW.toISOString(), weightKg: 80, impedance: 9 }, 7], tapes: 'nada', menu: 3 })!;
    expect(r.profile).toBeNull();
    expect(r.measurements).toHaveLength(1);
    expect(r.measurements[0].impedance).toBeUndefined();
    expect(r.menu).toEqual(emptyState().menu);
  });
  it('planilha exportada pode ser importada de volta', () => {
    const back = readCsv(csvText(s));
    expect(back.skipped).toBe(0);
    expect(back.measurements.map((m) => [m.at, Number(m.weightKg.toFixed(2)), m.impedance])).toEqual(s.measurements.map((m) => [m.at, Number(m.weightKg.toFixed(2)), 512]));
    expect(mergeMeasurements(s.measurements, back.measurements).added).toBe(0);
  });
  it('lê planilhas de outros apps', () => {
    const a = readCsv('Data,Hora,Peso(kg),IMC,Gordura corporal(%),Água(%),Gordura visceral\n25/12/2025,07:10,"82,4","26,0","25,1","53,2",9\n26/12/2025,,"82,0",,,,');
    expect(a.measurements).toHaveLength(2);
    expect(a.measurements[0]).toMatchObject({ weightKg: 82.4, given: { fatPct: 25.1, waterPct: 53.2, visceral: 9 } });
    expect(new Date(a.measurements[0].at).getHours()).toBe(7);
    expect(a.measurements[1].given).toBeUndefined();
    const b = readCsv('Time\tWeight (lb)\tBody fat (%)\n12/25/2025 7:10 PM\t180.0\t24.5');
    expect(b.measurements[0].weightKg).toBeCloseTo(81.65, 2);
    expect(new Date(b.measurements[0].at)).toEqual(new Date(2025, 11, 25, 19, 10));
    expect(readCsv('Nome;Cor\na;b').error).toMatch(/colunas de data e de peso/);
    expect(readCsv('Data;Peso\nontem;82\n31/02/2026;80\n01/02/2026;80').skipped).toBe(2);
  });
});

describe('demonstração', () => {
  it('é coerente: gordura cai junto com o peso', () => {
    const d = demoState(NOW);
    const o = overview(d, NOW)!;
    const first = bodyOf(d.profile!, d.measurements[0]);
    expect(o.body.fatPct).toBeLessThan(first.fatPct);
    expect(o.rate!.kgPerWeek).toBeLessThan(-0.2);
    expect(d.measurements.every((m) => Date.parse(m.at) <= NOW.getTime())).toBe(true);
  });
});
