/** Relatório em texto: para colar numa conversa com o Claude ou mandar por mensagem. */
import { foodName, type DayMenu } from '../plan/cardapio';
import { homePortion, portion } from '../plan/alimentos';
import { SLOT_LABEL } from '../plan/pratos';
import type { TrainingPlan } from '../plan/treino';
import { sinceText } from '../report/metricas';
import { bodyOf, marginText, type Overview } from '../report/relatorio';
import type { Avoid, Condition, Diet, Goal, Limitation, Measurement, Routine } from '../types';
import { fromDay, fullDate, list, num, shortDate, WEEKDAYS } from '../util';

export const GOAL_LABEL: Record<Goal, string> = { perder: 'Perder gordura', recompor: 'Trocar gordura por músculo', manter: 'Manter', ganhar: 'Ganhar massa' };
export const ROUTINE_LABEL: Record<Routine, string> = {
  sentado: 'Quase sempre na cadeira', misto: 'Metade na cadeira, metade em pé', em_pe: 'Em pé ou andando', pesado: 'Trabalho físico pesado',
};
export const DIET_LABEL: Record<Diet, string> = { onivoro: 'Come de tudo', vegetariano: 'Vegetariana', vegano: 'Vegana' };
export const AVOID_LABEL: Record<Avoid, string> = {
  lactose: 'Lactose', gluten: 'Glúten', ovo: 'Ovo', peixe: 'Peixe', porco: 'Porco', castanhas: 'Castanhas e amendoim', soja: 'Soja',
};
export const CONDITION_LABEL: Record<Condition, string> = {
  marcapasso: 'Marca-passo ou implante eletrônico', gestante: 'Gestação', diabetes: 'Diabetes', renal: 'Doença renal',
  coracao: 'Problema no coração ou pressão alta', transtorno: 'Transtorno alimentar, atual ou passado',
};
export const LIMIT_LABEL: Record<Limitation, string> = { joelho: 'Joelho', lombar: 'Lombar', ombro: 'Ombro' };

/** Uma medida por semana, para o histórico caber numa mensagem. */
function weekly(history: Measurement[], max = 12): Measurement[] {
  const out: Measurement[] = [];
  for (let i = history.length - 1; i >= 0 && out.length < max; i--) {
    const prev = out.at(-1);
    if (!prev || Date.parse(prev.at) - Date.parse(history[i].at) >= 6.5 * 86_400_000) out.push(history[i]);
  }
  return out.reverse();
}

export function reportText(o: Overview): string {
  const { profile: p, energy: e } = o;
  const L: string[] = [];
  L.push(`Relatório do Prumo, ${fullDate(new Date(o.latest.at))}`, '', o.headline, ...o.summary, '');
  if (!o.limited) L.push(`Nota ${o.score.total} de 100: ${o.score.parts.map((x) => `${x.label === 'IMC' ? 'IMC' : x.label.toLowerCase()} ${Math.round(x.points)}/${Math.round(x.max)}`).join(', ')}.`, '');
  if (o.block !== 'transtorno') {
    L.push('MEDIDAS');
    for (const m of o.limited ? o.metrics.filter((x) => x.key === 'peso') : o.metrics) {
      const unit = m.unit ? `${m.unit === '%' ? '' : ' '}${m.unit}` : '';
      const extra = [m.sub, m.band?.label, m.sincePrevious && sinceText(m.sincePrevious)].filter(Boolean).join('; ');
      L.push(`- ${m.label}: ${m.text}${unit}${extra ? ` (${extra})` : ''}`);
    }
    if (o.tape) {
      const t = o.tape;
      L.push(`- Fita em ${shortDate(fromDay(t.date))}: ${list([t.waistCm && `cintura ${num(t.waistCm)} cm`, t.hipCm && `quadril ${num(t.hipCm)} cm`, t.neckCm && `pescoço ${num(t.neckCm)} cm`].filter((x): x is string => !!x))}`);
    }
    if (o.change && !o.limited) L.push(`- Em ${o.change.days} dias: ${o.change.text}`);
    L.push('');
  }
  L.push('O QUE FAZER PRIMEIRO');
  o.priorities.forEach((x, i) => L.push(`${i + 1}. ${x.title}. ${x.why}`, ...x.how.map((h) => `   - ${h}`), `   ${x.goal}`));
  if (!o.limited) {
    L.push('', 'PLANO');
    if (o.diet) L.push(`- ${num(e.kcal, 0)} kcal por dia: ${e.proteinG} g de proteína, ${e.carbG} g de carboidrato, ${e.fatG} g de gordura`, `- Água: ${num(e.waterMl / 1000)} litros por dia`);
    L.push(`- Treino: ${p.trainingDays} ${p.trainingDays === 1 ? 'dia' : 'dias'} por semana`);
  }
  if (o.alerts.length) L.push('', 'ATENÇÃO', ...o.alerts.map((a) => `- ${a.title}: ${a.text}`));
  if (!o.limited) L.push('', marginText(o));
  return L.join('\n');
}

/** Pergunta pronta com os dados, para o Claude analisar. */
export function claudePrompt(o: Overview): string {
  const { profile: p } = o;
  const facts = [
    `${p.sex === 'M' ? 'Sexo masculino' : 'Sexo feminino'}, ${o.age} anos, ${num(p.heightCm, 0)} cm`,
    ...(o.limited || !o.diet ? [] : [`Objetivo: ${GOAL_LABEL[o.goal].toLowerCase()}`]),
    `Rotina: ${ROUTINE_LABEL[p.routine].toLowerCase()}, ${p.trainingDays} ${p.trainingDays === 1 ? 'treino' : 'treinos'} por semana`,
    `Alimentação: ${DIET_LABEL[p.diet].toLowerCase()}${p.avoid.length ? `, evita ${list(p.avoid.map((a) => AVOID_LABEL[a].toLowerCase()))}` : ''}`,
    ...(p.conditions.length ? [`Saúde: ${list(p.conditions.map((c) => CONDITION_LABEL[c].toLowerCase()))}`] : []),
    ...(p.limitations.length ? [`Dor ou limitação: ${list(p.limitations.map((x) => LIMIT_LABEL[x].toLowerCase()))}`] : []),
  ];
  const rows = o.block === 'transtorno' ? [] : weekly(o.history).map((m) => {
    const c = bodyOf(p, m);
    const fat = c.method === 'estimativa' || o.limited ? '' : `, ${num(c.fatPct)}% de gordura, ${num(c.leanKg)} kg de massa magra`;
    return `- ${shortDate(new Date(m.at))}: ${num(m.weightKg)} kg${fat}`;
  });
  const care = [
    o.block === 'gestante' && 'Estou em gestação: não sugira dieta, calorias nem meta de peso. O pré-natal confirma tudo.',
    o.block === 'transtorno' && 'Tenho ou tive transtorno alimentar: não cite peso, calorias, porcentagens nem metas do corpo. Fale de regularidade, força e bem-estar.',
    !o.diet && 'Tenho doença renal: não sugira quantidades de proteína, potássio, fósforo, sal ou água. Ajude com as perguntas para a consulta.',
  ].filter((x): x is string => !!x);
  return [
    ...(o.limited
      ? ['Me ajude com base nestes dados do app Prumo. Responda em português, com linguagem simples:', '1) duas coisas boas para fazer nesta semana; 2) o que vale perguntar numa consulta.']
      : [
        'Analise meu corpo com base nestes dados do app Prumo, que lê minha balança de bioimpedância. Responda em português, com linguagem simples e números concretos:',
        '1) como estou hoje; 2) o que mudou e se foi gordura ou músculo; 3) as duas coisas mais importantes para fazer nesta semana; 4) o que vale perguntar numa consulta.',
      ]),
    ...care,
    'Diga quando um número não for confiável. Não faça diagnóstico.',
    '', 'QUEM SOU', ...facts.map((f) => `- ${f}`),
    ...(rows.length > 1 ? ['', 'HISTÓRICO', ...rows] : []),
    '', reportText(o),
  ].join('\n');
}

/** `counting` mostra calorias e gramas; sem ele, só medidas caseiras. */
export function menuText(week: DayMenu[], avoid: Avoid[], counting: boolean): string {
  return week.map((d) => [
    `${WEEKDAYS[d.day].toUpperCase()}${counting ? ` (${num(d.total.kcal, 0)} kcal)` : ''}`,
    ...d.meals.map((m) => `${SLOT_LABEL[m.slot]}: ${m.dish.nome}. ${m.items.map((i) => `${foodName(i.food, { avoid })}, ${counting ? portion(i.food, i.units).main : homePortion(i.food, i.units)}`).join('; ')}`),
  ].join('\n')).join('\n\n');
}

export const walkText = (t: TrainingPlan): string => {
  const n = t.walk.days.filter(Boolean).length;
  return [`Caminhada: ${t.walk.minutes} minutos, ${n} ${n === 1 ? 'dia' : 'dias'} por semana.`, t.walk.how, t.walk.next].filter(Boolean).join(' ');
};

export function trainingText(t: TrainingPlan): string {
  return [
    ...t.workouts.flatMap((w) => [
      `${w.nome.toUpperCase()}: ${w.foco} (${WEEKDAYS[t.week.indexOf(w.id)]}, ${w.minutes} min)`,
      ...w.items.map((i) => `- ${i.ex.nome}: ${i.sets} x ${i.reps}`), '',
    ]),
    walkText(t), ...t.notes,
  ].join('\n');
}
