/** Cada medida do corpo, com régua, leitura e o que fazer com ela. */
import type { Composition } from '../body/composicao';
import {
  bandOf, bmiRuler, fatRuler, leanRuler, muscleRuler, proteinRuler, visceralRuler, waterRuler, type Band, type Ruler,
} from '../body/faixas';
import type { Goal, Profile } from '../types';
import { num, shown, signed } from '../util';

export type MetricKey =
  | 'peso' | 'gordura' | 'magra' | 'musculo' | 'visceral' | 'agua' | 'proteina' | 'minerais' | 'imc' | 'basal' | 'idade';

export interface Delta {
  text: string;
  /** null = nem bom nem ruim. */
  good: boolean | null;
}

export interface Metric {
  key: MetricKey;
  label: string;
  text: string;
  unit: string;
  sub?: string;
  /** Posição na régua; na massa magra é o índice por altura, não os quilos. */
  at?: number;
  ruler?: Ruler;
  band?: Band;
  what: string;
  how: string;
  sincePrevious?: Delta;
  sinceFirst?: Delta;
}

interface Def {
  label: string;
  unit: string;
  digits: number;
  value: (c: Composition) => number | undefined;
  sub?: (c: Composition) => string;
  at?: (c: Composition) => number;
  ruler?: (p: Profile, age: number, c: Composition) => Ruler;
  /** +1 = subir é bom, −1 = descer é bom, 0 = depende. */
  better: (goal: Goal, tone: Band['tone'] | undefined) => 1 | -1 | 0;
  what: string;
  how: (tone: Band['tone'] | undefined, waterMl: number) => string;
}

const DEFS: Record<MetricKey, Def> = {
  peso: {
    label: 'Peso', unit: 'kg', digits: 1, value: (c) => c.weightKg,
    better: (g) => (g === 'perder' ? -1 : g === 'ganhar' ? 1 : 0),
    what: 'Tudo somado: gordura, músculo, água, órgãos e ossos. Varia até 2 kg no mesmo dia com água, sal e comida.',
    how: () => 'Pese-se sempre no mesmo horário e compare semanas, não dias.',
  },
  gordura: {
    label: 'Gordura corporal', unit: '%', digits: 1, value: (c) => c.fatPct, sub: (c) => `${num(c.fatKg)} kg`,
    ruler: (p, age) => fatRuler(p.sex, age),
    better: (_g, t) => (t === 'baixo' ? 1 : -1),
    what: 'A parte do seu peso que é gordura. Um mínimo é essencial para hormônios e órgãos; o excesso sobrecarrega coração e articulações.',
    how: (t) =>
      t === 'baixo' ? 'Coma um pouco mais, com gorduras boas como azeite, abacate e castanhas.'
      : t === 'bom' ? 'Está no lugar certo. Mantenha o treino de força e a proteína em toda refeição.'
      : 'Três coisas resolvem: comer um pouco menos do que gasta, proteína em toda refeição e treino de força.',
  },
  magra: {
    label: 'Massa magra', unit: 'kg', digits: 1, value: (c) => c.leanKg, sub: (c) => `${num(c.ffmi)} kg por m² de altura`,
    at: (c) => c.ffmi, ruler: (p) => leanRuler(p.sex),
    better: () => 1,
    what: 'Tudo que não é gordura: músculos, água, órgãos e ossos. A régua desconta a sua altura.',
    how: (t) =>
      t === 'atencao' ? 'Prioridade para o treino de força e para a proteína do plano. Evite dietas muito restritivas.'
      : 'É o que segura seu metabolismo. Ao emagrecer, a meta é perder gordura sem mexer aqui.',
  },
  musculo: {
    label: 'Músculo esquelético', unit: '%', digits: 1, value: (c) => c.musclePct, sub: (c) => `${num(c.muscleKg!)} kg`,
    ruler: (p, age) => muscleRuler(p.sex, age),
    better: () => 1,
    what: 'O músculo que move o corpo. É o que mais protege sua força e sua independência com a idade.',
    how: (t) =>
      t === 'atencao' ? 'A porcentagem sobe de dois jeitos: ganhando músculo e perdendo gordura. O plano faz os dois.'
      : 'Mantenha de 2 a 4 treinos de força por semana.',
  },
  visceral: {
    label: 'Gordura visceral', unit: '', digits: 0, value: (c) => c.visceral, sub: () => 'índice, não quilos',
    ruler: () => visceralRuler,
    better: () => -1,
    what: 'A gordura que fica entre os órgãos da barriga, a mais ligada a diabetes e pressão alta.',
    how: (t) =>
      t === 'bom' ? 'Dentro do normal. Caminhar todos os dias ajuda a manter assim.'
      : 'É a que responde mais rápido: caminhada diária, menos álcool e ultraprocessados, e dormir de 7 a 9 horas.',
  },
  agua: {
    label: 'Água corporal', unit: '%', digits: 1, value: (c) => c.waterPct, sub: (c) => `${num(c.waterKg!)} kg`,
    ruler: (p) => waterRuler(p.sex),
    better: () => 1,
    what: 'Músculo guarda muita água e gordura guarda pouca. Por isso a porcentagem sobe quando a gordura cai.',
    how: (_t, ml) => `Beba perto de ${num(ml / 1000)} litros por dia, mais nos dias quentes ou de treino. Beber além disso não sobe este número.`,
  },
  proteina: {
    label: 'Proteína corporal', unit: '%', digits: 1, value: (c) => c.proteinPct, sub: (c) => `${num(c.proteinKg!)} kg`,
    ruler: () => proteinRuler,
    better: () => 1,
    what: 'Estimativa da proteína que forma músculos e órgãos. Não tem relação direta com a proteína do prato de hoje.',
    how: () => 'Acompanha o músculo: treino de força e proteína bem distribuída no dia.',
  },
  minerais: {
    label: 'Minerais e ossos', unit: 'kg', digits: 1, value: (c) => c.mineralKg,
    better: () => 0,
    what: 'Estimativa a partir da massa magra. Não mede densidade óssea e não detecta osteoporose.',
    how: () => 'Cálcio (leite, folhas verde-escuras, sardinha), sol com moderação e exercício com carga cuidam dos ossos.',
  },
  imc: {
    label: 'IMC', unit: '', digits: 1, value: (c) => c.bmi, sub: () => 'kg por m²',
    ruler: (_p, age) => bmiRuler(age),
    better: (_g, t) => (t === 'baixo' ? 1 : t === 'bom' ? 0 : -1),
    what: 'Peso dividido pela altura ao quadrado. Não separa músculo de gordura, então vale menos que a gordura corporal.',
    how: () => 'Use como referência geral. Quem tem muito músculo pode ter IMC alto e estar saudável.',
  },
  basal: {
    label: 'Metabolismo basal', unit: 'kcal', digits: 0, value: (c) => c.bmr, sub: () => 'por dia, em repouso',
    better: () => 0,
    what: 'O que o corpo gasta em 24 horas só para funcionar, parado.',
    how: () => 'O plano nunca pede para você comer muito abaixo dele. Mais músculo aumenta esse gasto aos poucos.',
  },
  idade: {
    label: 'Idade corporal', unit: 'anos', digits: 0, value: (c) => c.bodyAge,
    better: () => -1,
    what: 'Compara sua composição com a média de cada idade. Serve de motivação, não de diagnóstico.',
    how: () => 'Cai quando a gordura diminui e o músculo se mantém.',
  },
};

/** Na doença renal o app não orienta comida nem água: estas frases entram no lugar. */
const WITHOUT_DIET: Partial<Record<MetricKey, string>> = {
  gordura: 'Treino de força e caminhada ajudam. A parte da comida precisa vir da sua equipe de saúde.',
  magra: 'O treino de força cuida dela. Quanto de proteína comer é uma pergunta para a sua equipe de saúde.',
  musculo: 'Treino de força, no ritmo que você tolera. Quanto de proteína comer é uma pergunta para a sua equipe de saúde.',
  agua: 'Quanto beber depende do seu tratamento. Siga o que sua equipe de saúde definiu.',
  proteina: 'Acompanha o músculo. Não aumente a proteína da comida sem orientação.',
  minerais: 'Na doença renal, cuidar dos ossos faz parte do tratamento. Pergunte sobre cálcio, fósforo e vitamina D.',
  basal: 'Mais músculo aumenta esse gasto aos poucos.',
};

export const METRIC_ORDER: MetricKey[] = [
  'peso', 'gordura', 'magra', 'musculo', 'visceral', 'agua', 'proteina', 'minerais', 'imc', 'basal', 'idade',
];

export const sinceText = (d: Delta, from = 'a anterior'): string => (/^0/.test(d.text) ? `igual ${from === 'a anterior' ? 'à anterior' : from}` : `${d.text} desde ${from}`);

export const metricLabel = (k: MetricKey): string => DEFS[k].label;
export const metricUnit = (k: MetricKey): string => DEFS[k].unit;
export const metricDigits = (k: MetricKey): number => DEFS[k].digits;
export const metricValue = (k: MetricKey, c: Composition): number | undefined => DEFS[k].value(c);

export function metrics(
  p: Profile, age: number, c: Composition,
  plan: { goal: Goal; waterMl: number; diet: boolean },
  compare: { previous?: Composition; first?: Composition } = {},
): Metric[] {
  return METRIC_ORDER.flatMap((key): Metric[] => {
    const d = DEFS[key];
    const value = d.value(c);
    if (value === undefined) return [];
    const ruler = d.ruler?.(p, age, c);
    const at = d.at?.(c) ?? value;
    const band = ruler && bandOf(ruler, at);
    const delta = (from?: Composition): Delta | undefined => {
      const before = from && d.value(from);
      // Medidas feitas de jeitos diferentes não se comparam; o peso, sim.
      if (before === undefined || (key !== 'peso' && key !== 'imc' && key !== 'basal' && from!.method !== c.method)) return undefined;
      const diff = shown(value, d.digits) - shown(before, d.digits);
      const text = signed(diff, d.digits);
      const dir = d.better(plan.goal, band?.tone);
      return { text, good: /^0/.test(text) || !dir ? null : Math.sign(diff) === dir };
    };
    return [{
      key, label: d.label, text: num(value, d.digits), unit: d.unit, sub: d.sub?.(c), at: ruler && at, ruler, band,
      what: d.what, how: (!plan.diet && WITHOUT_DIET[key]) || d.how(band?.tone, plan.waterMl),
      sincePrevious: delta(compare.previous), sinceFirst: delta(compare.first),
    }];
  });
}
