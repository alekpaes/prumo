import { describe, expect, it } from 'vitest';
import { compose } from '../src/core/body/composicao';
import { alimentos, food, fraction, macrosOf, portion } from '../src/core/plan/alimentos';
import { adapt, allowed, buildWeek, dishesFor, editKey, equivalent, shoppingList, slotsFor, swapsFor } from '../src/core/plan/cardapio';
import { energyPlan, type EnergyPlan } from '../src/core/plan/energia';
import { DISHES, dishById, SPLITS } from '../src/core/plan/pratos';
import type { Avoid, Diet, Profile } from '../src/core/types';

const base: Profile = {
  name: '', sex: 'M', birth: '1991-05-10', heightCm: 178, goal: 'perder', pace: 'moderado', routine: 'sentado', trainingDays: 3,
  place: 'academia', level: 'iniciante', limitations: [], diet: 'onivoro', avoid: [], whey: false, meals: 5, cooking: 'pratico', conditions: [],
};
const edits = (seed = 1) => ({ seed, templates: {}, foods: {} });
const target = (kcal: number, protein: number): EnergyPlan => {
  const fatG = Math.round((kcal * 0.28) / 9);
  return { bmr: 0, activity: 0, tdee: 0, kcal, proteinG: protein, fatG, carbG: Math.round((kcal - protein * 4 - fatG * 9) / 4), fiberG: 25, waterMl: 2500, kgPerWeek: 0, floored: false };
};
const AVOID: Avoid[] = ['lactose', 'gluten', 'ovo', 'peixe', 'porco', 'castanhas', 'soja'];

describe('dados', () => {
  it('todo prato usa alimentos que existem, dentro dos limites', () => {
    const ids = new Set<string>();
    for (const d of DISHES) {
      expect(ids.has(d.id)).toBe(false);
      ids.add(d.id);
      for (const [k, u] of d.itens) {
        const f = food(k);
        expect(u, `${d.id} ${k}`).toBeGreaterThanOrEqual(f.min);
        expect(u, `${d.id} ${k}`).toBeLessThanOrEqual(f.max);
        expect(Math.abs(u / f.passo - Math.round(u / f.passo)), `${d.id} ${k}`).toBeLessThan(1e-6);
      }
    }
  });
  it('energia declarada bate com os macronutrientes', () => {
    for (const f of Object.values(alimentos)) {
      const [kcal, p, c, g, fibra] = f.por100;
      if (kcal < 40) continue;
      const calc = 4 * p + 4 * c + 9 * g;
      const low = 4 * p + 4 * Math.max(0, c - fibra) + 2 * fibra + 9 * g;
      expect(kcal, f.key).toBeGreaterThan(low * 0.8);
      expect(kcal, f.key).toBeLessThan(calc * 1.15);
    }
  });
  it('salada composta confere com a soma da TACO', () => {
    // por 100 g: alface 11, tomate 15, pepino 10, cenoura crua 34 kcal
    expect((40 * 11 + 60 * 15 + 30 * 10 + 20 * 34) / 150).toBeCloseTo(food('salada').por100[0], 0);
  });
  it('divisões das refeições somam 100%', () => {
    for (const s of Object.values(SPLITS)) expect(Object.values(s).reduce((a, b) => a! + b!, 0)).toBeCloseTo(1, 6);
  });
});

describe('restrições', () => {
  const diets: Diet[] = ['onivoro', 'vegetariano', 'vegano'];
  it('toda combinação tem opção em todas as refeições e nenhum item proibido', () => {
    let least = Infinity;
    for (const diet of diets)
      for (let mask = 0; mask < 128; mask++) {
        const avoid = AVOID.filter((_, i) => mask & (1 << i));
        const r = { diet, avoid, whey: false };
        for (const slot of slotsFor(6)) {
          const options = dishesFor(slot, r);
          least = Math.min(least, options.length);
          expect(options.length, `${diet} ${avoid} ${slot}`).toBeGreaterThan(0);
          for (const d of options) for (const [k] of d.itens) expect(allowed(food(adapt(k, r)!), r)).toBe(true);
        }
      }
    expect(least).toBeGreaterThanOrEqual(1);
  });
  it('trocas automáticas', () => {
    expect(adapt('pao_frances', { diet: 'onivoro', avoid: ['gluten'], whey: false })).toBe('pao_sg');
    expect(adapt('leite', { diet: 'vegano', avoid: [], whey: false })).toBe('leite_soja');
    expect(adapt('leite', { diet: 'vegano', avoid: ['soja'], whey: false })).toBe('leite_coco');
    expect(adapt('patinho', { diet: 'vegetariano', avoid: [], whey: false })).toBeNull();
    expect(adapt('whey', { diet: 'onivoro', avoid: [], whey: false })).toBeNull();
  });
});

const PROFILES: Profile[] = (['onivoro', 'vegetariano', 'vegano'] as Diet[]).flatMap((diet) =>
  [false, true].flatMap((whey) =>
    ([3, 4, 5, 6] as const).flatMap((meals) => (['pratico', 'variado'] as const).map((cooking) => ({ ...base, diet, whey, meals, cooking }))),
  ),
);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('semana', () => {
  it('com o plano real de cada pessoa, calorias fecham todo dia e a proteína fecha na semana', { timeout: 60_000 }, () => {
    let worstK = 0;
    let worstP = 0;
    let worstDayP = 0;
    let fiber = 0;
    for (const over of PROFILES)
      for (const [sex, heightCm, weightKg] of [['F', 155, 48], ['F', 163, 72], ['F', 170, 105], ['M', 170, 62], ['M', 178, 85], ['M', 185, 125]] as const)
        for (const goal of ['perder', 'ganhar'] as const) {
          const p: Profile = { ...over, sex, heightCm, goal, trainingDays: 4 };
          const e = energyPlan(p, 35, compose({ sex, age: 35, heightCm, weightKg, impedance: 500 }));
          const week = buildWeek(p, e, edits(5));
          expect(week).toHaveLength(7);
          const tag = `${p.diet} pó=${p.whey} ${p.meals}x ${p.cooking} ${sex}${weightKg} ${goal} ${e.kcal}kcal/${e.proteinG}g`;
          for (const d of week) {
            expect(d.meals).toHaveLength(p.meals);
            const k = d.total.kcal / e.kcal - 1;
            expect(Math.abs(k), `${tag} dia ${d.day}`).toBeLessThan(0.065);
            worstK = Math.max(worstK, Math.abs(k));
            worstDayP = Math.min(worstDayP, d.total.p / e.proteinG - 1);
          }
          const pr = avg(week.map((d) => d.total.p)) / e.proteinG - 1;
          expect(pr, tag).toBeGreaterThan(-0.12);
          worstP = Math.min(worstP, pr);
          fiber = Math.max(fiber, avg(week.map((d) => d.total.fibra)));
        }
    console.log(`pior dia kcal ${(worstK * 100).toFixed(1)}%, pior semana proteína ${(worstP * 100).toFixed(1)}%, pior dia proteína ${(worstDayP * 100).toFixed(1)}%, maior fibra média ${fiber.toFixed(0)} g`);
  });

  it('variedade: peixe duas vezes, carne vermelha com moderação, sem exagero de ovo nem lanche repetido no dia', () => {
    for (let seed = 1; seed <= 25; seed++)
      for (const cooking of ['pratico', 'variado'] as const) {
        const week = buildWeek({ ...base, cooking }, target(2000, 140), edits(seed));
        const mains = week.flatMap((d) => d.meals.filter((m) => m.dish.kind === 'prato'));
        const count = (b: string) => mains.filter((m) => m.dish.base === b).length;
        expect(count('peixe'), `semente ${seed} ${cooking}`).toBeGreaterThanOrEqual(2);
        expect(count('carne')).toBeLessThanOrEqual(5);
        expect(count('porco')).toBeLessThanOrEqual(3);
        for (const d of week) {
          expect(new Set(d.meals.map((m) => m.dish.id)).size).toBe(d.meals.length);
          const eggs = d.meals.flatMap((m) => m.items).filter((i) => i.food.key === 'ovo').reduce((a, i) => a + i.units, 0);
          expect(eggs, `semente ${seed} dia ${d.day}`).toBeLessThanOrEqual(6);
        }
        const doubles = week.filter((d) => d.meals.some((m) => m.leftover)).length;
        if (cooking === 'pratico') expect(doubles).toBeGreaterThanOrEqual(2);
        else expect(doubles).toBe(0);
      }
  });

  it('mesma semente, mesmo cardápio; outra semente, outro', () => {
    const ids = (seed: number) => buildWeek(base, target(2000, 140), edits(seed)).map((d) => d.meals.map((m) => m.dish.id).join()).join('|');
    expect(ids(4)).toBe(ids(4));
    expect(ids(4)).not.toBe(ids(5));
  });
});

describe('trocas', () => {
  const plan = target(2000, 140);
  it('trocar o prato e um alimento mantém o dia na meta', () => {
    const e = edits(2);
    e.templates = { [editKey(0, 'almoco')]: 'p2' };
    e.foods = { [editKey(0, 'almoco', 1)]: 'batata' } as Record<string, string>;
    const lunch = buildWeek(base, plan, e)[0].meals.find((m) => m.slot === 'almoco')!;
    expect(lunch.dish.id).toBe('p2');
    expect(lunch.items[1].food.key).toBe('batata');
    expect(Math.abs(buildWeek(base, plan, e)[0].total.kcal / 2000 - 1)).toBeLessThan(0.05);
  });
  it('troca guardada que passou a ser proibida é ignorada', () => {
    const e = { seed: 2, templates: { [editKey(0, 'almoco')]: 'p2' }, foods: { [editKey(1, 'almoco', 0)]: 'patinho' } };
    const week = buildWeek({ ...base, diet: 'vegano' }, plan, e);
    expect(week.flatMap((d) => d.meals.flatMap((m) => m.items)).every((i) => allowed(i.food, { diet: 'vegano', avoid: [], whey: false }))).toBe(true);
  });
  it('opções de troca são permitidas, sem repetição e com porção equivalente', () => {
    const r = { diet: 'onivoro' as const, avoid: ['gluten' as const], whey: false };
    const rice = swapsFor({ food: food('arroz'), units: 4, index: 0 }, 'prato', r);
    expect(rice.length).toBeGreaterThan(4);
    expect(rice.every((o) => allowed(o.food, r) && o.food.key !== 'arroz')).toBe(true);
    const potato = rice.find((o) => o.food.key === 'batata')!;
    expect(macrosOf(potato.food, potato.units).c / macrosOf(food('arroz'), 4).c).toBeCloseTo(1, 0);
    expect(equivalent(food('frango_peito'), 1.2, food('tilapia'))).toBeCloseTo(1.5, 1);
    for (const f of Object.values(alimentos)) {
      const opts = swapsFor({ food: f, units: f.min, index: 0 }, 'prato', r);
      expect(new Set(opts.map((o) => o.food.key)).size).toBe(opts.length);
    }
  });
});

describe('textos', () => {
  it('porções em medida caseira', () => {
    expect(portion(food('arroz'), 4)).toEqual({ main: '4 colheres de sopa', note: '100 g' });
    expect(portion(food('feijao_carioca'), 0.5)).toEqual({ main: '½ concha média', note: '45 g' });
    expect(portion(food('frango_peito'), 1.2)).toEqual({ main: '120 g', note: 'cerca de 1 filé médio' });
    expect([0.5, 1, 1.5, 2.25].map(fraction)).toEqual(['½', '1', '1½', '2¼']);
  });
  it('lista de compras soma a semana e separa a salada', () => {
    const list = shoppingList(buildWeek(base, target(2000, 140), edits(1)), { avoid: ['lactose'] });
    const all = list.flatMap((a) => a.itens);
    expect(list[0].corredor).toBe('Hortifruti');
    expect(all.some((i) => i.nome === 'Tomate')).toBe(true);
    expect(new Set(all.map((i) => i.nome)).size).toBe(all.length);
    expect(all.every((i) => /^\d/.test(i.quantidade))).toBe(true);
    expect(all.some((i) => /zero lactose/.test(i.nome))).toBe(true);
  });
  it('pratos por id', () => expect(dishById('p1')?.nome).toMatch(/Frango/));
});
