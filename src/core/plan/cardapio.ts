/** Monta a semana, ajusta as porções para a meta do dia e gera a lista de compras. */
import type { Avoid, Diet, MenuEdits, Profile } from '../types';
import { clamp, rng, roundTo } from '../util';
import {
  addMacros, alimentos, food, macrosOf, ZERO, type Corredor, type Food, type Grupo, type Macros, type Tag,
} from './alimentos';
import type { EnergyPlan } from './energia';
import { DISHES, dishById, SLOT_KIND, SPLITS, type Base, type Dish, type Kind, type Slot } from './pratos';

type Rules = Pick<Profile, 'diet' | 'avoid' | 'whey'>;

const BY_DIET: Record<Diet, Tag[]> = {
  onivoro: [],
  vegetariano: ['carne', 'ave', 'porco', 'peixe'],
  vegano: ['carne', 'ave', 'porco', 'peixe', 'ovo', 'laticinio'],
};
/** Lactose e glúten têm versão adaptada no mercado; os demais são cortados. */
const BY_AVOID: Partial<Record<Avoid, Tag>> = { ovo: 'ovo', peixe: 'peixe', porco: 'porco', castanhas: 'castanhas', soja: 'soja' };
const GLUTEN_FREE: Record<string, string> = { pao_frances: 'pao_sg', pao_integral: 'pao_sg', macarrao: 'macarrao_sg', aveia: 'aveia' };
const FALLBACK: Record<string, string[]> = {
  leite: ['leite_soja', 'leite_coco'],
  leite_soja: ['leite', 'leite_coco'],
  castanha_para: ['linhaca'],
  castanha_caju: ['linhaca'],
  whey: ['proteina_vegetal'],
};

export function allowed(f: Food, r: Rules): boolean {
  if (f.tags.includes('whey') && !r.whey) return false;
  // Uma proteína em pó só: a vegetal fica para quem é vegano.
  if (f.key === 'proteina_vegetal' && r.diet !== 'vegano') return false;
  if (f.tags.some((t) => BY_DIET[r.diet].includes(t))) return false;
  if (r.avoid.some((a) => BY_AVOID[a] && f.tags.includes(BY_AVOID[a]!))) return false;
  if (r.avoid.includes('gluten') && f.tags.includes('gluten') && f.key !== 'aveia') return false;
  return true;
}

/** Troca o alimento por uma versão permitida, ou devolve null. */
export function adapt(key: string, r: Rules): string | null {
  const first = r.avoid.includes('gluten') ? (GLUTEN_FREE[key] ?? key) : key;
  if (allowed(food(first), r)) return first;
  return FALLBACK[key]?.find((k) => allowed(food(k), r)) ?? null;
}

export function foodName(f: Food, r: Pick<Rules, 'avoid'>): string {
  if (r.avoid.includes('lactose') && f.tags.includes('laticinio')) return f.key === 'whey' ? 'Whey isolado' : `${f.nome} zero lactose`;
  if (r.avoid.includes('gluten') && f.key === 'aveia') return `${f.nome} sem glúten`;
  return f.nome;
}

export const dishAllowed = (dish: Dish, r: Rules): boolean =>
  (!dish.essencial || allowed(food(dish.essencial), r)) && dish.itens.every(([k]) => adapt(k, r) !== null);

export function dishesFor(slot: Slot, r: Rules): Dish[] {
  return DISHES.filter((x) => x.kind === SLOT_KIND[slot] && (slot === 'jantar' || !x.soJantar) && dishAllowed(x, r));
}

export interface MenuItem {
  food: Food;
  units: number;
  /** Posição no prato original; identifica a troca feita pela pessoa. */
  index: number;
  /** Entrou para fechar a meta do dia, não faz parte da receita. */
  extra?: 'proteina' | 'energia';
}
export interface Meal {
  slot: Slot;
  dish: Dish;
  items: MenuItem[];
  total: Macros;
  /** Mesmo prato do jantar da véspera: dá para cozinhar em dobro. */
  leftover: boolean;
}
export interface DayMenu {
  day: number;
  meals: Meal[];
  total: Macros;
}

/** Quantas vezes por semana cada base pode aparecer antes de perder preferência. */
const QUOTA: Partial<Record<Base, number>> = { carne: 4, porco: 2, peixe: 4, ovo: 2, ave: 5 };
const HEAVY: ReadonlySet<Base> = new Set<Base>(['ave', 'carne', 'porco', 'peixe', 'ovo']);
/** No modo prático, quantas vezes o mesmo café ou lanche volta na semana. */
const REPEATS: Record<Kind, number> = { cafe: 3, lanche: 3, ceia: 4, prato: 1 };

/** Pratos do dia a dia, preferidos quando não há restrição. */
const COMMON = new Set(['c1', 'c2', 'c4', 'c5', 'c8', 'l1', 'l2', 'l4', 'l6', 'l10', 'p1', 'p2', 'p4', 'p6', 'p7', 'p11', 'p15']);

type Style = Rules & Pick<Profile, 'cooking'>;

function pickWeek(r: Style, slots: Slot[], seed: number): Record<string, string>[] {
  const rand = rng(seed * 7919 + 17);
  const used = new Map<string, number>();
  const bases = new Map<Base, number>();
  const week: Record<string, string>[] = [];
  const practical = r.cooking === 'pratico';
  for (let day = 0; day < 7; day++) {
    const today: Record<string, string> = {};
    const yesterday = week[day - 1] ?? {};
    // As principais primeiro: os lanches se adaptam a elas, e não o contrário.
    const order = [...slots].sort((a, b) => Number(SLOT_KIND[b] === 'prato') - Number(SLOT_KIND[a] === 'prato'));
    for (const slot of order) {
      const kind = SLOT_KIND[slot];
      const leftover = practical && slot === 'almoco' ? dishById(yesterday.jantar ?? '') : undefined;
      let best = leftover && !leftover.soJantar ? leftover : null;
      let bestScore = best ? Infinity : -Infinity;
      for (const x of best ? [] : dishesFor(slot, r)) {
        const count = used.get(x.id) ?? 0;
        const again = practical && count > 0 && count < REPEATS[kind] && yesterday[slot] !== x.id;
        let score = rand() * 2 + (again ? 4 : -10 * count);
        if (COMMON.has(x.id)) score += 1.2;
        if (Object.values(today).includes(x.id)) score -= 12;
        if (practical && x.id === 'p10') score -= 3; // salmão: caro para o dia a dia
        if (HEAVY.has(x.base) && Object.values(today).some((id) => dishById(id)?.base === x.base)) score -= 6;
        if (kind === 'prato') {
          const n = bases.get(x.base) ?? 0;
          const quota = QUOTA[x.base];
          if (quota !== undefined) score += n >= quota ? -8 : (quota - n) / 2;
          if (dishById(yesterday[slot] ?? '')?.base === x.base) score -= 2;
        }
        if (score > bestScore) {
          best = x;
          bestScore = score;
        }
      }
      if (!best) continue;
      today[slot] = best.id;
      used.set(best.id, (used.get(best.id) ?? 0) + 1);
      if (kind === 'prato') bases.set(best.base, (bases.get(best.base) ?? 0) + 1);
    }
    week.push(today);
  }
  return week;
}

const FIXED: ReadonlySet<Grupo> = new Set<Grupo>(['verdura', 'salada', 'molho', 'bebida']);

interface Cell {
  slot: number;
  food: Food;
  units: number;
  ideal: number;
  step: Macros;
}

/**
 * Ajusta as porções em passos caseiros (meia concha, uma colher) até o dia chegar perto da
 * meta. Descida por coordenadas: testa cada passo e cada par de passos e fica com o melhor.
 */
function solve(cells: Cell[], slotTargets: number[], plan: Pick<EnergyPlan, 'kcal' | 'proteinG' | 'carbG' | 'fatG'>): void {
  const slotKcal = slotTargets.map(() => 0);
  let t = ZERO;
  for (const c of cells) {
    const m = macrosOf(c.food, c.units);
    t = addMacros(t, m);
    slotKcal[c.slot] += m.kcal;
  }
  const rel = (v: number, target: number) => (v - target) / target;
  // Fibra demais de uma vez pesa no intestino: acima disto ela passa a custar.
  const fiberCap = Math.max(38, plan.kcal * 0.019);
  const cost = (m: Macros): number => {
    const p = rel(m.p, plan.proteinG);
    return 45 * rel(m.kcal, plan.kcal) ** 2 + (p < 0 ? 9 * p * p : 2.5 * Math.max(0, p - 0.08) ** 2)
      + 2 * rel(m.g, plan.fatG) ** 2 + rel(m.c, plan.carbG) ** 2 + 0.9 * Math.max(0, rel(m.fibra, fiberCap)) ** 2;
  };
  const slotCost = (i: number, kcal: number) => 0.9 * rel(kcal, slotTargets[i]) ** 2;
  const shape = (c: Cell, units: number) => 0.09 * ((units - c.ideal) / Math.max(c.ideal, c.food.passo)) ** 2;

  const free = cells.filter((c) => !FIXED.has(c.food.grupo));
  const moves = free.flatMap((c) => [1, -1].map((dir) => ({ c, dir })));
  const fits = ({ c, dir }: (typeof moves)[number]) => {
    const u = c.units + dir * c.food.passo;
    return u >= c.food.min - 1e-9 && u <= c.food.max + 1e-9;
  };
  const shift = (m: Macros, s: Macros, d: number): Macros => ({
    kcal: m.kcal + s.kcal * d, p: m.p + s.p * d, c: m.c + s.c * d, g: m.g + s.g * d, fibra: m.fibra + s.fibra * d,
  });

  for (let round = 0; round < 400; round++) {
    const now = cost(t);
    let best: { gain: number; list: typeof moves } = { gain: 1e-6, list: [] };
    const ok = moves.filter(fits);
    const single = ok.map((m) => {
      const kcal = slotKcal[m.c.slot] + m.c.step.kcal * m.dir;
      const own = slotCost(m.c.slot, kcal) - slotCost(m.c.slot, slotKcal[m.c.slot])
        + shape(m.c, m.c.units + m.dir * m.c.food.passo) - shape(m.c, m.c.units);
      return { m, own, total: shift(t, m.c.step, m.dir) };
    });
    for (let i = 0; i < single.length; i++) {
      const a = single[i];
      const gain = now - cost(a.total) - a.own;
      if (gain > best.gain) best = { gain, list: [a.m] };
      for (let j = i + 1; j < single.length; j++) {
        const b = single[j];
        if (a.m.c === b.m.c) continue;
        let own = a.own + b.own;
        if (a.m.c.slot === b.m.c.slot) {
          const s = a.m.c.slot;
          const da = a.m.c.step.kcal * a.m.dir;
          const db = b.m.c.step.kcal * b.m.dir;
          own += slotCost(s, slotKcal[s] + da + db) - slotCost(s, slotKcal[s] + da) - slotCost(s, slotKcal[s] + db) + slotCost(s, slotKcal[s]);
        }
        const pair = now - cost(shift(a.total, b.m.c.step, b.m.dir)) - own;
        if (pair > best.gain) best = { gain: pair, list: [a.m, b.m] };
      }
    }
    if (!best.list.length) return;
    for (const { c, dir } of best.list) {
      c.units = Math.round((c.units + dir * c.food.passo) * 100) / 100;
      slotKcal[c.slot] += c.step.kcal * dir;
      t = shift(t, c.step, dir);
    }
  }
}

export const slotsFor = (meals: Profile['meals']): Slot[] => Object.keys(SPLITS[meals]) as Slot[];
export const editKey = (day: number, slot: Slot, index?: number): string =>
  index === undefined ? `${day}|${slot}` : `${day}|${slot}|${index}`;

const PROTEIN_EXTRA: Record<Kind, string[]> = {
  prato: ['ovo', 'tofu', 'pts', 'lentilha', 'grao_de_bico'],
  cafe: ['whey', 'proteina_vegetal', 'iogurte_desnatado', 'ovo', 'cottage', 'leite_soja'],
  lanche: ['whey', 'proteina_vegetal', 'iogurte_desnatado', 'cottage', 'ovo', 'leite_soja'],
  ceia: ['iogurte_desnatado', 'cottage', 'whey', 'proteina_vegetal', 'leite_soja'],
};
const ENERGY_EXTRA: Record<Kind, string[]> = {
  prato: ['azeite', 'abacaxi', 'laranja', 'abacate', 'batata_doce'],
  cafe: ['banana', 'aveia', 'pasta_amendoim', 'leite', 'linhaca'],
  lanche: ['banana', 'castanha_caju', 'leite', 'linhaca'],
  ceia: ['banana', 'castanha_para', 'linhaca'],
};
/** Extras contam a partir daqui, para nunca coincidir com a posição de um item da receita. */
const EXTRA_INDEX = 100;

interface Row {
  slot: Slot;
  dish: Dish;
  parts: { f: Food; units: number; index: number; extra?: MenuItem['extra'] }[];
}

export function buildWeek(p: Profile, plan: EnergyPlan, edits: MenuEdits): DayMenu[] {
  const slots = slotsFor(p.meals);
  const week = pickWeek(p, slots, edits.seed).map((today, day) => {
    const rows = slots.flatMap((slot): Row[] => {
      const chosen = dishById(edits.templates[editKey(day, slot)] ?? '');
      const dish = chosen && dishAllowed(chosen, p) ? chosen : dishById(today[slot] ?? '');
      if (!dish) return [];
      const parts = dish.itens.flatMap(([key, units], index) => {
        const own = adapt(key, p);
        return own === null ? [] : [custom(p, edits, day, slot, index, food(own), units)];
      });
      return [{ slot, dish, parts }];
    });
    return balance(rows, p, plan, edits, day);
  });
  week.forEach((d, i) => {
    const dinner = week[i - 1]?.meals.find((m) => m.slot === 'jantar')?.dish.id;
    for (const m of d.meals) if (m.slot === 'almoco') m.leftover = m.dish.id === dinner;
  });
  return week;
}

/** Aplica a troca que a pessoa fez neste item, se ela ainda for permitida. */
function custom(p: Profile, edits: MenuEdits, day: number, slot: Slot, index: number, own: Food, units: number): Row['parts'][number] {
  const f = alimentos[edits.foods[editKey(day, slot, index)] ?? ''];
  return f && f.key !== own.key && allowed(f, p) ? { f, index, units: equivalent(own, units, f) } : { f: own, index, units };
}

/** Ajusta porções e, se elas não bastarem, acrescenta ou tira itens até o dia fechar. */
function balance(rows: Row[], p: Profile, plan: EnergyPlan, edits: MenuEdits, day: number): DayMenu {
  const split = SPLITS[p.meals];
  const aims = rows.map((r) => plan.kcal * split[r.slot]!);
  let menu = portions(rows, aims, plan, day);
  for (let round = 0; round < 8; round++) {
    const off = (m: DayMenu) => 2 * Math.abs(m.total.kcal / plan.kcal - 1) + Math.max(0, 0.97 - m.total.p / plan.proteinG);
    const options: Row[][] = [];
    const replace = (i: number, parts: Row['parts']) => options.push(rows.map((r, j) => (j === i ? { ...r, parts } : r)));
    const tryExtra = (extra: NonNullable<MenuItem['extra']>, table: Record<Kind, string[]>) => {
      rows.forEach((r, i) => {
        const has = (key: string) => r.parts.some((x) => x.f.key === key);
        if (r.parts.filter((x) => x.extra).length >= (plan.kcal > 2500 ? 3 : 2) || (extra === 'proteina' && r.parts.some((x) => x.extra === 'proteina'))) return;
        const keys = table[r.dish.kind].map((k) => adapt(k, p)).filter((k): k is string => k !== null && !has(k));
        // Na proteína, alterna entre as duas primeiras opções para não repetir o reforço todo dia.
        const tries = extra === 'energia' ? keys : [keys[day % Math.max(1, Math.min(2, keys.length))], keys[0]];
        for (const key of new Set(tries)) {
          if (!key) continue;
          const index = EXTRA_INDEX + r.parts.filter((x) => x.extra).length;
          replace(i, [...r.parts, { ...custom(p, edits, day, r.slot, index, food(key), food(key).min), extra }]);
        }
      });
    };
    if (menu.total.p < plan.proteinG * 0.93) tryExtra('proteina', PROTEIN_EXTRA);
    if (menu.total.kcal < plan.kcal * 0.96) tryExtra('energia', ENERGY_EXTRA);
    if (menu.total.kcal > plan.kcal * 1.04) {
      // Nas metas baixas, as porções mínimas podem passar do total: sai o item menos importante.
      rows.forEach((r, i) => r.parts.forEach((x, j) => {
        const main = j === 0 || x.f.grupo === 'proteina' || x.f.grupo === 'ovo' || FIXED.has(x.f.grupo);
        if (!main && r.parts.length > 2) replace(i, r.parts.filter((y) => y !== x));
      }));
    }
    let best: { rows: Row[]; menu: DayMenu } | null = null;
    for (const next of options) {
      const m = portions(next, aims, plan, day);
      if (off(m) < off(best?.menu ?? menu) - 0.01) best = { rows: next, menu: m };
    }
    if (!best) break;
    ({ rows, menu } = best);
  }
  return menu;
}

function portions(rows: Row[], aims: number[], plan: EnergyPlan, day: number): DayMenu {
  const byRow = rows.map(({ parts }, slot) => {
    const kcal = parts.reduce((a, x) => a + macrosOf(x.f, x.units).kcal, 0);
    return parts.map(({ f, units }): Cell => {
      const ideal = clamp(FIXED.has(f.grupo) ? units : (units * aims[slot]) / kcal, f.min, f.max);
      return { slot, food: f, units: clamp(roundTo(ideal, f.passo), f.min, f.max), ideal, step: macrosOf(f, f.passo) };
    });
  });
  solve(byRow.flat(), aims, plan);
  const meals = rows.map(({ slot, dish, parts }, i): Meal => {
    const items = parts.map(({ index, extra }, j): MenuItem => ({ food: byRow[i][j].food, units: byRow[i][j].units, index, extra }));
    return { slot, dish, items, leftover: false, total: items.reduce((a, x) => addMacros(a, macrosOf(x.food, x.units)), ZERO) };
  });
  return { day, meals, total: meals.reduce((a, m) => addMacros(a, m.total), ZERO) };
}

/** Nutriente que a troca preserva em cada grupo. */
const KEEP: Partial<Record<Grupo, 'p' | 'c' | 'kcal'>> = { proteina: 'p', ovo: 'p', queijo: 'p', cereal: 'c', pao: 'c', feijao: 'c' };

/** Porção de `to` equivalente a `units` de `from`. */
export function equivalent(from: Food, units: number, to: Food): number {
  if (from.grupo === 'verdura' && to.grupo === 'verdura') return units;
  const key = KEEP[from.grupo] ?? 'kcal';
  const have = macrosOf(from, units)[key];
  const per = macrosOf(to, 1)[key] || macrosOf(to, 1).kcal;
  return clamp(Math.round(have / per / to.passo) * to.passo, to.min, to.max);
}

const POOLS: Partial<Record<Grupo, string[]>> = {
  pao: ['pao_frances', 'pao_integral', 'pao_sg', 'goma', 'cuscuz', 'batata_doce', 'mandioca'],
  queijo: ['minas', 'mozarela', 'ricota', 'cottage', 'requeijao', 'ovo'],
};

/** Opções para trocar um item, já na porção equivalente. */
export function swapsFor(item: MenuItem, kind: Dish['kind'], r: Rules): { food: Food; units: number }[] {
  const { food: from } = item;
  let keys = POOLS[from.grupo] ?? Object.values(alimentos).filter((f) => f.grupo === from.grupo).map((f) => f.key);
  if (from.grupo === 'proteina' || from.grupo === 'ovo') {
    const all = Object.values(alimentos).filter((f) => f.grupo === 'proteina' || f.grupo === 'ovo');
    keys = kind === 'prato'
      ? all.filter((f) => f.key !== 'whey').map((f) => f.key)
      : ['ovo', 'frango_desfiado', 'atum', 'tofu', 'whey', 'minas', 'cottage'];
  }
  if (from.key === 'cuscuz' && kind === 'cafe') keys = POOLS.pao!;
  if (from.key === 'aveia') keys = ['aveia', 'linhaca', 'chia'];
  const seen = new Set<string>([from.key]);
  return keys.flatMap((k) => {
    const key = r.avoid.includes('gluten') ? (GLUTEN_FREE[k] ?? k) : k;
    const f = food(key);
    if (seen.has(key) || !allowed(f, r)) return [];
    seen.add(key);
    return [{ food: f, units: equivalent(from, item.units, f) }];
  });
}

export interface ShoppingItem {
  nome: string;
  quantidade: string;
}

/** A salada do prato, separada no que se compra: gramas por porção. */
const SALAD: [string, number][] = [['Folhas (alface, rúcula, agrião)', 40], ['Tomate', 60], ['Pepino', 30], ['Cenoura', 20]];

export function shoppingList(week: DayMenu[], r: Pick<Rules, 'avoid'>): { corredor: Corredor; itens: ShoppingItem[] }[] {
  const sums = new Map<string, { f: Food; nome: string; grams: number; units: number }>();
  const put = (f: Food, nome: string, grams: number, units: number) => {
    const s = sums.get(nome) ?? { f, nome, grams: 0, units: 0 };
    s.grams += grams;
    s.units += units;
    sums.set(nome, s);
  };
  for (const { food: f, units } of week.flatMap((d) => d.meals.flatMap((m) => m.items))) {
    if (f.key === 'salada') {
      for (const [nome, g] of SALAD) put(f, nome, units * g * f.cru, units);
      continue;
    }
    const plain = foodName(f, r);
    const nome = f.compra ? (plain === f.nome ? f.compra : plain.replace(f.nome, f.compra)) : plain;
    put(f, nome, units * f.medida[2] * f.cru, units);
  }
  const order: Corredor[] = ['Hortifruti', 'Açougue e peixaria', 'Laticínios e ovos', 'Mercearia', 'Padaria'];
  return order.flatMap((corredor) => {
    const itens = [...sums.values()]
      .filter((s) => s.f.corredor === corredor)
      .map((s) => ({ nome: s.nome, quantidade: quantity(s.f, s.grams, s.units) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return itens.length ? [{ corredor, itens }] : [];
  });
}

function quantity(f: Food, grams: number, units: number): string {
  if (f.porUnidade) {
    const n = Math.ceil(units - 0.01);
    if (f.medida[0] === 'fatia') return `${n} fatias`;
    if (f.key === 'ovo') return `${n} unidades`;
    return `${n} ${n === 1 ? 'unidade' : 'unidades'}`;
  }
  const liquid = f.medida[0] === 'copo' || f.key === 'azeite';
  if (grams >= 1000) {
    const v = Math.ceil(grams / 100) / 10;
    return `${v.toLocaleString('pt-BR', { minimumFractionDigits: v % 1 ? 1 : 0 })} ${liquid ? 'L' : 'kg'}`;
  }
  const step = grams < 100 ? 10 : 50;
  return `${Math.ceil(grams / step) * step} ${liquid ? 'ml' : 'g'}`;
}
