import { describe, expect, it } from 'vitest';
import { claudePrompt, menuText, reportText, trainingText, walkText } from '../src/core/io/texto';
import { alimentos, homePortion } from '../src/core/plan/alimentos';
import { buildWeek, dishesFor } from '../src/core/plan/cardapio';
import { canPlanDiet } from '../src/core/plan/energia';
import { advise } from '../src/core/plan/revisao';
import { trainingPlan } from '../src/core/plan/treino';
import { overview } from '../src/core/report/relatorio';
import type { AppState, Condition, Place } from '../src/core/types';
import { daily, NOW, person, state } from './apoio';

const com = (conditions: Condition[], over: Partial<AppState> = {}) =>
  overview(state({ profile: person({ sex: 'F', heightCm: 165, conditions }), measurements: daily(20, 82, -0.1, 520), ...over }), NOW)!;
const tudo = (o: ReturnType<typeof com>) => [o.headline, ...o.summary, ...o.priorities.flatMap((p) => [p.title, p.why, ...p.how, p.goal]), ...o.alerts.map((a) => a.text), ...o.metrics.map((m) => m.how), reportText(o), claudePrompt(o)].join('\n');

describe('doença renal', () => {
  const o = com(['renal']);
  it('não prescreve comida, calorias nem água em nenhum texto', () => {
    expect(canPlanDiet(o.profile)).toBe(false);
    expect(o.diet).toBe(false);
    expect(o.goal).toBe('manter');
    expect(tudo(o)).not.toMatch(/kcal por dia:|\d g de proteína|litros por dia|cardápio|Coma perto|Beba perto/i);
    expect(o.priorities[0].id).toBe('consulta');
    expect(o.alerts.some((a) => a.title === 'Doença renal')).toBe(true);
    expect(advise(o, 'quase_sempre', 0).delta).toBe(0);
  });
  it('avisa sobre perda de peso e peso baixo', () => {
    expect(com(['renal'], { measurements: daily(20, 70, -0.8, 520) }).priorities.map((p) => p.id)).toContain('perda');
    expect(com(['renal'], { measurements: daily(20, 48, 0, 600) }).priorities.map((p) => p.id)).toContain('perda');
  });
  it('somada a gestação ou transtorno, continua sem dieta', () => {
    for (const c of ['gestante', 'transtorno'] as Condition[]) {
      const x = com(['renal', c]);
      expect(x.limited).toBe(true);
      expect(x.diet).toBe(false);
      expect(JSON.stringify(x.priorities) + x.summary.join()).not.toMatch(/cardápio/);
    }
  });
});

describe('treino por condição', () => {
  const plano = (conditions: Condition[], over: Parameters<typeof person>[0] = {}, age = 34) => trainingPlan(person({ conditions, trainingDays: 5, ...over }), age);
  it('na gestação não há ficha de força', () => {
    for (const place of ['academia', 'casa', 'caminhada'] as Place[]) {
      const t = plano(['gestante'], { place });
      expect(t.workouts).toHaveLength(0);
      expect(t.week.every((x) => x === null)).toBe(true);
      expect(t.walk).toMatchObject({ minutes: 15, pace: 'confortável' });
      expect(t.steps).toBe(0);
      expect(t.progression).toBe('');
      expect(t.notes.join(' ')).toMatch(/pré-natal.*sangramento/);
    }
  });
  it('com transtorno alimentar o volume tem teto e não cresce sozinho', () => {
    const t = plano(['transtorno'], { trainingDays: 6, goal: 'perder' });
    expect(t.workouts).toHaveLength(3);
    expect(t.walk.days.filter(Boolean)).toHaveLength(2);
    expect(t.walk.next).toBe('');
    expect(t.steps).toBe(0);
  });
  it('coração e 65 anos ou mais começam devagar', () => {
    expect(plano(['coracao']).walk).toMatchObject({ minutes: 15, pace: 'confortável' });
    expect(plano([], { level: 'intermediario' }, 70).walk).toMatchObject({ minutes: 15, pace: 'confortável' });
    expect(plano([], { level: 'intermediario' }).walk.pace).toBe('rápido');
  });
  it('segue o objetivo em vigor: quem está abaixo do peso caminha menos', () => {
    const p = person({ goal: 'perder', trainingDays: 2 });
    const dias = (t: ReturnType<typeof trainingPlan>) => t.walk.days.filter(Boolean).length * t.walk.minutes;
    expect(dias(trainingPlan(p, 34, 'ganhar'))).toBeLessThan(dias(trainingPlan(p, 34)));
  });
  it('os textos não têm espaço sobrando nem número zerado', () => {
    for (const c of [[], ['gestante'], ['transtorno'], ['coracao'], ['renal']] as Condition[][])
      for (const trainingDays of [0, 3]) {
        const t = plano(c, { trainingDays });
        for (const x of [walkText(t), trainingText(t)]) expect(x).not.toMatch(/ {2}|undefined|\b0 passos/);
      }
  });
});

describe('transtorno alimentar e gestação', () => {
  it('o cardápio em texto sai sem calorias e sem gramas', () => {
    const o = com(['transtorno']);
    const texto = menuText(buildWeek(o.profile, o.energy, { seed: 1, templates: {}, foods: {} }), [], false);
    expect(texto).not.toMatch(/kcal|\d+ g\b/);
  });
  it('toda medida caseira evita gramas', () => {
    for (const f of Object.values(alimentos)) expect(homePortion(f, f.min), f.key).not.toMatch(/\d+ (g|ml)\b/);
  });
  it('o pedido ao Claude leva o cuidado junto', () => {
    expect(claudePrompt(com(['transtorno']))).toMatch(/não cite peso, calorias/);
    expect(claudePrompt(com(['transtorno']))).not.toMatch(/82,0 kg|\d% de gordura|Analise meu corpo/);
    expect(claudePrompt(com(['gestante']))).toMatch(/não sugira dieta/);
    expect(claudePrompt(com(['renal']))).toMatch(/não sugira quantidades de proteína/);
  });
});

describe('nomes dos pratos', () => {
  it('não prometem o que a pessoa evita', () => {
    const nomes = (avoid: Parameters<typeof person>[0]) => {
      const p = person(avoid);
      return (['cafe', 'lanche1', 'almoco', 'jantar', 'ceia'] as const).flatMap((s) => dishesFor(s, p).map((x) => `${x.nome}. ${x.preparo}`)).join('\n');
    };
    expect(nomes({ avoid: ['castanhas'] })).not.toMatch(/castanha|amendoim/i);
    expect(nomes({ avoid: ['soja'] })).not.toMatch(/soja|tofu|shoyu/i);
    expect(nomes({ avoid: ['gluten'] })).not.toMatch(/pão francês|pão integral|shoyu/i);
    expect(nomes({ avoid: ['ovo'] })).not.toMatch(/\bovos?\b|omelete/i);
    expect(nomes({ avoid: ['peixe'] })).not.toMatch(/atum|sardinha|salmão|tilápia/i);
    expect(nomes({ avoid: ['porco'] })).not.toMatch(/lombo/i);
    expect(nomes({ diet: 'vegano' })).not.toMatch(/queijo|iogurte|frango|carne|ricota|cottage/i);
  });
});
