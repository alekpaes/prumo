/** Revisão da semana: compara o ritmo real com o esperado e ajusta as calorias com cuidado. */
import type { Overview } from '../report/relatorio';
import type { Adherence, AppState } from '../types';
import { clamp, DAY, fromDay, num, signed } from '../util';

export interface Advice {
  title: string;
  text: string;
  /** Mudança nas calorias diárias. */
  delta: number;
  next: string;
}

export const ADHERENCE_LABEL: Record<Adherence, string> = {
  quase_sempre: 'Quase sempre', metade: 'Mais ou menos metade', pouco: 'Pouco',
};

const LIMIT = 400;

/** Dias até a próxima revisão: 0 quando já dá para fazer. */
export function reviewIn(s: AppState, now: Date): number {
  const first = s.measurements.map((m) => Date.parse(m.at)).sort((a, b) => a - b)[0];
  if (first === undefined) return 14;
  const last = s.reviews.at(-1);
  const due = last ? fromDay(last.date).getTime() + 6.5 * DAY : first + 13.5 * DAY;
  return Math.max(0, Math.ceil((due - now.getTime()) / DAY));
}

export function advise(o: Overview, adherence: Adherence, currentAdjust: number): Advice {
  const { rate, energy: e, body: c, goal } = o;
  const bounded = (d: number) => clamp(currentAdjust + d, -LIMIT, LIMIT) - currentAdjust;
  if (o.block || !o.diet) {
    return { title: 'Sem ajuste automático', text: 'No seu caso, mudanças na alimentação passam pela equipe de saúde.', delta: 0, next: 'Leve o histórico na próxima consulta.' };
  }
  if (!rate) {
    return {
      title: 'Ainda faltam pesagens', text: 'Para medir o ritmo são necessárias pelo menos 4 pesagens espalhadas por 7 dias ou mais.', delta: 0,
      next: 'Pese-se 3 vezes nesta semana, sempre ao acordar.',
    };
  }
  const real = rate.kgPerWeek;
  const pace = `${signed(real, 2)} kg por semana`;
  const pct = real / c.weightKg;

  if (goal === 'manter') {
    if (Math.abs(real) <= 0.2) return { title: 'Peso estável', text: `Ritmo de ${pace}. É exatamente o objetivo.`, delta: 0, next: 'Siga igual e capriche nas cargas do treino.' };
    const delta = bounded(real > 0 ? -100 : 100);
    return { title: real > 0 ? 'Subindo devagar' : 'Descendo devagar', text: `Ritmo de ${pace}. Um ajuste pequeno segura o peso.`, delta, next: 'Confira de novo na próxima semana.' };
  }

  const dir = goal === 'ganhar' ? 1 : -1;
  const progress = real * dir;
  const expected = Math.abs(e.kgPerWeek);
  const tooFast = goal === 'ganhar' ? real > Math.max(0.5, 0.006 * c.weightKg) : pct < -0.011;
  if (tooFast) {
    return {
      title: 'Rápido demais',
      text: goal === 'ganhar' ? `Ritmo de ${pace}: parte disso vira gordura.` : `Ritmo de ${pace}. Acima de 1% do peso por semana, o corpo também gasta músculo.`,
      delta: bounded(-dir * 150), next: 'Mantenha a proteína e o treino de força.',
    };
  }
  if (progress >= expected * 0.6) {
    return { title: 'No ritmo certo', text: `Ritmo de ${pace}, perto do esperado (${signed(e.kgPerWeek, 2)}).`, delta: 0, next: 'Não mude nada: o que funciona merece continuar.' };
  }
  if (adherence !== 'quase_sempre') {
    return {
      title: 'Antes de cortar, simplificar',
      text: `Ritmo de ${pace}. Como o plano não foi seguido na maior parte do tempo, mudar as calorias não ajudaria.`,
      delta: 0,
      next: adherence === 'pouco' ? 'Escolha uma refeição do dia para acertar todos os dias. Só uma.' : 'Deixe prontos o almoço e um lanche na véspera: são os que mais escapam.',
    };
  }
  if (goal === 'recompor' && Math.abs(real) < 0.25) {
    return { title: 'Olhe a cintura, não o peso', text: `Ritmo de ${pace}. Trocar gordura por músculo quase não mexe na balança.`, delta: 0, next: 'Meça a cintura e compare com a de duas semanas atrás.' };
  }
  if (e.floored && dir < 0) {
    return { title: 'Calorias no mínimo seguro', text: `Ritmo de ${pace}. Não vale cortar mais comida.`, delta: 0, next: 'Some 15 minutos de caminhada por dia e revise de novo em uma semana.' };
  }
  const delta = bounded(dir * 120);
  return {
    title: progress > 0.05 ? 'Um pouco devagar' : 'Peso parado',
    text: `Ritmo de ${pace}; o esperado era ${signed(e.kgPerWeek, 2)}. ${delta ? 'Um ajuste pequeno destrava.' : 'O ajuste automático chegou ao limite.'}`,
    delta,
    next: delta ? 'As porções do cardápio já mudam junto.' : 'Vale rever o plano com nutricionista.',
  };
}

export const adviceSummary = (a: Advice): string =>
  a.delta ? `${a.title}: ${a.delta > 0 ? 'mais' : 'menos'} ${num(Math.abs(a.delta), 0)} kcal por dia` : a.title;
