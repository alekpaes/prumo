/** Junta tudo em um relatório: como está o corpo, o que fazer primeiro e quando procurar ajuda. */
import { compose, FAT_MARGIN, type Composition } from '../body/composicao';
import { bandOf, bmiRuler, fatLimits, fatRuler, leanRuler, muscleRuler, waistHeightRuler, waistRuler, type Tone } from '../body/faixas';
import { tapeCheck, type TapeCheck } from '../body/fita';
import { trend, weeklyRate, type Rate, type TrendPoint } from '../body/tendencia';
import { canPlanDiet, effectiveGoal, energyPlan, planBlock, project, targets, type Block, type EnergyPlan, type Projection, type Targets } from '../plan/energia';
import { trainingPlan } from '../plan/treino';
import type { AppState, Goal, Measurement, Profile, Tape } from '../types';
import { ageOn, DAY, daysBetween, fromDay, num, roundTo, shown, signed } from '../util';
import { metrics, type Metric } from './metricas';
import { score, type Score } from './nota';

export function bodyOf(p: Profile, m: Measurement): Composition {
  return compose({
    sex: p.sex, age: ageOn(p.birth, new Date(m.at)), heightCm: p.heightCm, weightKg: m.weightKg,
    impedance: m.impedance, given: m.given, givenBy: m.source === 'balanca' ? 'balanca' : 'informado',
  });
}

export interface Priority {
  id: string;
  title: string;
  why: string;
  how: string[];
  /** O que esperar em quatro semanas. */
  goal: string;
}
export interface Alert {
  title: string;
  text: string;
}
export interface Change {
  days: number;
  weightKg: number;
  fatKg: number;
  leanKg: number;
  /** Diferença de cintura no período, em cm. */
  waistCm?: number;
  text: string;
}

export interface Overview {
  profile: Profile;
  age: number;
  block: Block | null;
  /** Gestação ou transtorno alimentar: sem calorias, nota nem metas de peso. */
  limited: boolean;
  /** O app monta cardápio e meta de calorias; falso na doença renal. */
  diet: boolean;
  /** Objetivo em vigor; pode diferir do escolhido por segurança. */
  goal: Goal;
  /** Do mais antigo para o mais novo. */
  history: Measurement[];
  latest: Measurement;
  previous?: Measurement;
  body: Composition;
  trend: TrendPoint[];
  rate: Rate | null;
  tape?: Tape;
  tapeCheck?: TapeCheck;
  targets: Targets;
  energy: EnergyPlan;
  projection: Projection;
  metrics: Metric[];
  score: Score;
  headline: string;
  summary: string[];
  priorities: Priority[];
  strengths: string[];
  alerts: Alert[];
  change: Change | null;
  note: string;
}

export const kcalAdjustOf = (s: Pick<AppState, 'reviews'>): number => s.reviews.at(-1)?.kcalAdjust ?? 0;

const byDate = <T extends { at: string }>(xs: T[]): T[] => [...xs].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

export function overview(s: AppState, now: Date): Overview | null {
  const p = s.profile;
  const history = byDate(s.measurements);
  const latest = history.at(-1);
  if (!p || !latest) return null;
  const age = ageOn(p.birth, now);
  const previous = history.at(-2);
  const body = bodyOf(p, latest);
  const tape = [...s.tapes].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const freshTape = tape && daysBetween(fromDay(tape.date), now) <= 60 ? tape : undefined;
  const energy = energyPlan(p, age, body, kcalAdjustOf(s));
  const t = targets(p, age, body);
  const goal = effectiveGoal(p, age, body);
  const block = planBlock(p, age);
  const diet = canPlanDiet(p);
  const rate = weeklyRate(history, now);
  const o: Overview = {
    profile: p, age, block, limited: block !== null, diet, goal, history, latest, previous, body, tape, energy, rate,
    targets: t,
    trend: trend(history),
    tapeCheck: freshTape && tapeCheck(p.sex, p.heightCm, freshTape),
    projection: project(p, age, body, energy, t.goalKg),
    metrics: metrics(p, age, body, { goal, waterMl: energy.waterMl, diet }, {
      previous: previous && bodyOf(p, previous),
      first: history.length > 2 ? bodyOf(p, history[0]) : undefined,
    }),
    score: score(p, age, body, freshTape?.waistCm),
    headline: '', summary: [], priorities: [], strengths: [], alerts: [], change: change(p, history, s.tapes), note: '',
  };
  o.headline = headline(o);
  o.summary = summary(o);
  o.priorities = priorities(o);
  o.strengths = strengths(o);
  o.alerts = alerts(o);
  o.note = note(o);
  return o;
}

const toneOf = (o: Overview, key: Metric['key']): Tone | undefined => o.metrics.find((m) => m.key === key)?.band?.tone;

function headline(o: Overview): string {
  if (o.block === 'gestante') return 'Na gestação, quem define peso e dieta é o pré-natal.';
  if (o.block === 'transtorno') return 'Aqui o foco é comer com regularidade e se sentir bem.';
  if (o.body.method === 'estimativa') return 'Uma primeira estimativa, só pelo seu peso.';
  const fat = toneOf(o, 'gordura');
  const lean = bandOf(leanRuler(o.profile.sex), o.body.ffmi).label;
  const little = lean === 'Pouca';
  const strong = lean === 'Boa' || lean === 'Muito boa';
  if (fat === 'baixo') return 'Sua gordura está abaixo do saudável.';
  if (fat === 'bom') return little ? 'Gordura no lugar certo, mas falta músculo.' : strong ? 'Gordura saudável e uma boa base de músculo.' : 'Sua composição está saudável.';
  if (fat === 'atencao') return little ? 'Gordura acima do ideal e pouco músculo.' : strong ? 'Boa base de músculo, com gordura acima do ideal.' : 'Sua gordura está um pouco acima do ideal.';
  return little ? 'Gordura alta e pouco músculo: vale agir nos dois.' : strong ? 'Gordura alta, mas com uma boa base de músculo.' : 'Sua gordura está alta para a sua idade.';
}

/** Quilos de gordura além do limite saudável, mantendo a massa magra. */
const excessFat = (c: Composition, over: number): number => Math.max(0, c.fatKg - (c.leanKg * over) / (100 - over));

export function duration(weeks: number): string {
  if (weeks <= 10) return `${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`;
  const months = Math.round(weeks / 4.345);
  return `${months} meses`;
}

function summary(o: Overview): string[] {
  const { body: c, profile: p, age, targets: t } = o;
  const [low, over] = fatLimits(p.sex, age);
  if (o.block === 'gestante') return ['O corpo muda muito na gestação e as fórmulas de gordura deixam de valer. O Prumo guarda seu peso para você levar às consultas.'];
  if (o.block === 'transtorno') return [`Por segurança, calorias, metas de peso e nota ficam escondidas.${o.diet ? ' O cardápio mostra refeições completas e regulares, para usar junto com sua equipe de saúde.' : ''}`];
  const out: string[] = [];
  out.push(
    c.method === 'estimativa'
      ? `Pelo seu peso, altura, idade e sexo, cerca de ${num(c.fatPct, 0)}% do corpo é gordura. Suba na balança com os pés descalços para medir em vez de estimar.`
      : `Dos seus ${num(c.weightKg)} kg, ${num(c.fatKg)} kg são gordura e ${num(c.leanKg)} kg são massa magra: músculos, água, órgãos e ossos.`,
  );
  const extra = excessFat(c, over);
  if (c.fatPct >= over) {
    out.push(`Na sua idade, a gordura saudável vai de ${low}% a ${over}%. Você está com ${num(c.fatPct)}%, cerca de ${num(extra)} kg além do limite.`);
  } else if (c.fatPct >= low) {
    out.push(`Na sua idade, a gordura saudável vai de ${low}% a ${over}%. Você está com ${num(c.fatPct)}%, dentro da faixa.`);
  } else {
    out.push(`Na sua idade, a gordura saudável vai de ${low}% a ${over}%. Você está com ${num(c.fatPct)}%, abaixo do mínimo.`);
  }
  const { weeks } = o.projection;
  const diff = t.goalKg - c.weightKg;
  if (Math.abs(diff) >= 0.5 && weeks) {
    out.push(`Seguindo o plano, você ${diff < 0 ? 'chega a' : 'alcança'} ${num(t.goalKg)} kg em cerca de ${duration(weeks)}${t.firstKg ? `. A primeira parada é ${num(t.firstKg)} kg, que já melhora pressão, glicemia e disposição` : ''}.`);
  }
  return out;
}

function priorities(o: Overview): Priority[] {
  const { body: c, profile: p, energy: e, targets: t, rate, tapeCheck: tc } = o;
  if (o.block) return blocked(o);
  if (!o.diet) return withoutDiet(o);
  const out: (Priority & { weight: number })[] = [];
  const add = (weight: number, x: Priority) => out.push({ ...x, weight });
  const [, over, high] = fatLimits(p.sex, o.age);
  const minLean = p.sex === 'M' ? 17 : 15;
  const perMeal = Math.round(e.proteinG / Math.min(4, p.meals) / 5) * 5;
  const trains = p.trainingDays > 0 && p.place !== 'caminhada';
  const { walk } = trainingPlan(p, o.age, o.goal);
  const walkDays = walk.days.filter(Boolean).length;
  const force = trains
    ? `Treine força ${p.trainingDays} ${p.trainingDays === 1 ? 'vez' : 'vezes'} por semana, seguindo a ficha.`
    : 'Inclua dois treinos curtos de força por semana. Dá para fazer em casa, sem equipamento.';

  if (c.fatPct >= over && o.goal !== 'ganhar') {
    const four = Math.abs(e.kgPerWeek * 4);
    add(c.fatPct >= high ? 100 : 80, {
      id: 'gordura', title: 'Reduzir gordura sem perder músculo',
      why: `Você está com ${num(c.fatPct)}% e o limite saudável para a sua idade é ${over}%.`,
      how: [
        `Coma perto de ${num(e.kcal, 0)} kcal por dia. O cardápio da semana já fecha essa conta.`,
        `Chegue a ${e.proteinG} g de proteína, cerca de ${perMeal} g em cada refeição principal: é o que protege o músculo.`,
        force,
      ],
      goal: e.kgPerWeek < -0.05 ? `Em 4 semanas: cerca de ${num(four)} kg a menos na tendência.` : 'Em 4 semanas: a cintura menor, mesmo com o peso parecido.',
    });
  }
  if (c.fatPct < fatLimits(p.sex, o.age)[0] || c.bmi < 18.5) {
    add(110, {
      id: 'baixo', title: 'Ganhar peso com qualidade',
      why: c.bmi < 18.5 ? `Seu IMC é ${num(c.bmi)}, abaixo do mínimo saudável de 18,5.` : `Sua gordura, ${num(c.fatPct)}%, está abaixo do mínimo saudável.`,
      how: [`Coma perto de ${num(e.kcal, 0)} kcal por dia, sem pular refeições.`, 'Some azeite, castanhas e abacate: muita energia em pouco volume.', force],
      goal: 'Em 4 semanas: de 0,5 a 1,5 kg a mais. Se o peso cair sem você querer, procure uma consulta.',
    });
  }
  if ((c.visceral ?? 0) >= 10 || (tc?.waistHeight ?? 0) >= 0.5) {
    const byTape = (tc?.waistHeight ?? 0) >= 0.5;
    add((c.visceral ?? 0) >= 15 || (tc?.waistHeight ?? 0) >= 0.6 ? 95 : 70, {
      id: 'visceral', title: 'Baixar a gordura da barriga',
      why: byTape
        ? `Sua cintura mede ${num(tc!.waistHeight! * 100, 0)}% da altura. O ideal é ficar abaixo de 50%.`
        : `Seu índice visceral é ${num(c.visceral!, 0)} e o normal vai até 9. É a gordura mais ligada a diabetes e pressão alta.`,
      how: [`Caminhe ${walk.minutes} minutos em passo ${walk.pace}, ${walkDays} ${walkDays === 1 ? 'dia' : 'dias'} por semana.`, 'Troque refrigerante, suco de caixa e álcool por água na maioria dos dias.', 'Durma de 7 a 9 horas: dormir pouco aumenta a fome e o acúmulo na barriga.'],
      goal: 'Em 4 semanas: de 1 a 3 cm a menos de cintura. Meça com a fita na altura do umbigo.',
    });
  }
  const lowMuscle = c.musclePct !== undefined && c.ffmi < minLean + 1.5 && bandOf(muscleRuler(p.sex, o.age), c.musclePct).tone === 'atencao';
  if (c.ffmi < minLean || lowMuscle || o.goal === 'ganhar') {
    add(c.ffmi < minLean ? 90 : o.goal === 'ganhar' ? 75 : 60, {
      id: 'musculo', title: 'Construir músculo',
      why: c.ffmi < minLean
        ? `Sua massa magra é ${num(c.ffmi)} kg por m² de altura e o mínimo recomendado é ${minLean}.`
        : o.goal === 'ganhar' ? 'Músculo só cresce com as duas coisas juntas: estímulo e comida suficiente.' : `Seu músculo é ${num(c.musclePct!)}% do peso, abaixo da média para a sua idade.`,
      how: [force, `Distribua ${e.proteinG} g de proteína no dia, cerca de ${perMeal} g por refeição principal.`, 'Anote as cargas: o corpo só muda quando o treino fica um pouco mais difícil.'],
      goal: 'Em 4 semanas: mais repetições ou mais carga nos mesmos exercícios.',
    });
  }
  if (rate && rate.kgPerWeek < -0.012 * c.weightKg && rate.days >= 14) {
    add(105, {
      id: 'rapido', title: 'Desacelerar a perda',
      why: `Você está perdendo ${num(-rate.kgPerWeek)} kg por semana. Acima de 1% do peso por semana, parte do que sai é músculo.`,
      how: ['Não pule refeições e coma as porções completas do cardápio.', 'Mantenha a proteína e o treino de força.', 'Faça a revisão da semana: ela ajusta as calorias.'],
      goal: `Em 4 semanas: ritmo de até ${num(0.01 * c.weightKg)} kg por semana.`,
    });
  }
  if (c.method === 'estimativa') {
    add(85, MEASURE);
  }
  if (!trains && c.ffmi >= minLean && !out.some((x) => x.id === 'musculo')) {
    add(55, {
      id: 'forca', title: 'Colocar treino de força na semana',
      why: 'Sem ele, até um quarto do peso perdido pode ser músculo.',
      how: ['Comece com duas sessões de 25 minutos em casa.', 'Agachar, empurrar, puxar e elevar o quadril já trabalham o corpo todo.', 'A ficha já está pronta em Treino.'],
      goal: 'Em 4 semanas: 8 treinos feitos.',
    });
  }
  if (!o.tape) {
    add(30, {
      id: 'fita', title: 'Medir a cintura',
      why: 'A fita confere o que a balança diz e mostra progresso quando o peso não mexe.',
      how: ['Passe a fita na altura do umbigo, depois de soltar o ar, sem apertar.', 'Anote em Evolução, na parte da fita.', 'Repita a cada duas semanas, no mesmo horário.'],
      goal: `Meta para a sua altura: até ${num(p.heightCm / 2, 0)} cm.`,
    });
  }
  add(20, {
    id: 'constancia', title: 'Manter a rotina de pesagem',
    why: 'Um número isolado engana. Três ou mais por semana mostram a tendência.',
    how: ['Pese-se ao acordar, depois do banheiro.', 'Use pouca roupa e deixe a balança sempre no mesmo piso.', 'Deixe a balança à vista: ela mesma vira o lembrete.'],
    goal: 'Em 4 semanas: pelo menos 12 pesagens.',
  });
  add(10, {
    id: 'manter', title: 'Segurar o que já conquistou',
    why: `Sua faixa de peso saudável vai de ${num(t.healthyKg[0], 0)} a ${num(t.healthyKg[1], 0)} kg.`,
    how: ['Mantenha os treinos e a proteína.', 'Se a tendência subir 2 kg, volte ao cardápio por duas semanas.', 'Durma de 7 a 9 horas.'],
    goal: 'Em 4 semanas: peso estável, com variação de até 1 kg.',
  });
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3).map(({ weight: _w, ...x }) => x);
}

/** Sem cardápio nem calorias: o passo principal é um plano feito por quem acompanha a doença renal. */
function withoutDiet(o: Overview): Priority[] {
  const { body: c, profile: p, rate } = o;
  const { walk, workouts } = trainingPlan(p, o.age, o.goal);
  const out: Priority[] = [{
    id: 'consulta', title: 'Levar este relatório à consulta',
    why: 'Na doença renal, a proteína, o potássio, o fósforo, o sal e a água de cada dia mudam conforme o estágio.',
    how: ['Salve o PDF, no fim da aba Corpo, e mostre a quem cuida dos seus rins.', 'Pergunte quanto de cada um cabe no seu dia. A aba Dieta traz a lista de perguntas.', 'Se você já segue uma dieta, continue com ela.'],
    goal: 'O próximo passo: um plano alimentar feito por nefrologista ou nutricionista.',
  }];
  const falling = rate && rate.days >= 14 && rate.kgPerWeek < -0.005 * c.weightKg;
  if (c.bmi < 18.5 || falling) {
    out.push({
      id: 'perda', title: 'Contar sobre a perda de peso',
      why: c.bmi < 18.5 ? `Seu IMC é ${num(c.bmi)}, abaixo do mínimo saudável de 18,5.` : `Seu peso cai ${num(-rate!.kgPerWeek)} kg por semana.`,
      how: ['Na doença renal, emagrecer sem planejar costuma levar músculo junto.', 'Anote também se o apetite diminuiu.'],
      goal: 'Uma consulta marcada nas próximas semanas.',
    });
  } else if (c.method === 'estimativa') out.push(MEASURE);
  out.push({
    id: 'forca', title: 'Manter força e movimento',
    why: 'Exercício no ritmo que você tolera é recomendado na doença renal, e o músculo protege sua independência.',
    how: [
      workouts.length ? `Faça ${workouts.length === 1 ? 'o treino' : `os ${workouts.length} treinos`} da ficha, em Treino.` : 'Pergunte se você pode incluir dois treinos curtos de força por semana.',
      `Caminhe ${walk.minutes} minutos em passo ${walk.pace}, nos dias marcados.`, 'Pare se sentir fraqueza, tontura ou falta de ar fora do normal.',
    ],
    goal: 'Em 4 semanas: a rotina de movimento feita na maioria dos dias.',
  });
  return out;
}

const MEASURE: Priority = {
  id: 'medir', title: 'Medir a composição de verdade',
  why: 'Só com o peso, não dá para saber quanto é gordura e quanto é músculo.',
  how: ['Suba com os pés descalços e secos, bem no centro dos sensores de metal.', 'Espere até o app avisar que terminou, sem falar nem se apoiar.', 'De preferência de manhã, depois do banheiro e antes do café.', 'Se digitar o peso, copie também a gordura, a água e a visceral que o outro app mostrar.'],
  goal: 'Na próxima pesagem: gordura, músculo, água e visceral no relatório.',
};

function blocked(o: Overview): Priority[] {
  const { workouts } = trainingPlan(o.profile, o.age, o.goal);
  const food = o.diet
    ? { gestante: ['Use o cardápio como ideia de refeições completas.', 'Confirme no pré-natal o que evitar, como peixes crus e queijos não pasteurizados.'], transtorno: ['Siga os horários do cardápio, sem compensar depois.', 'Mantenha seu plano com a equipe de saúde como referência.'] }
    : { gestante: ['Na doença renal, o plano alimentar precisa vir do pré-natal e da nefrologia.', 'Leve o histórico de peso às consultas.'], transtorno: ['Siga os horários combinados com sua equipe de saúde, sem compensar depois.'] };
  if (o.block === 'gestante') {
    return [
      { id: 'prenatal', title: 'Levar seu peso ao pré-natal', why: 'O ganho esperado depende do peso antes da gestação e da semana.', how: ['Pese-se uma vez por semana, no mesmo horário.', 'Exporte o histórico em Ajustes e mostre na consulta.'], goal: 'Um registro por semana.' },
      { id: 'comer', title: 'Comer bem, sem dieta', why: 'Restringir calorias na gestação traz risco para você e para o bebê.', how: food.gestante, goal: 'Refeições regulares todos os dias.' },
    ];
  }
  return [
    { id: 'regular', title: 'Comer em horários regulares', why: 'Regularidade reduz a fome extrema e a sensação de perda de controle.', how: food.transtorno, goal: 'Todas as refeições do dia, na maioria dos dias.' },
    ...(workouts.length ? [{ id: 'forca', title: 'Ganhar força', why: 'O progresso aqui é a carga e a disposição, não o número da balança.', how: ['Faça os treinos da ficha, sem passar do combinado com sua equipe.', 'Anote as cargas.'], goal: 'Mais repetições nos mesmos exercícios.' }] : []),
    { id: 'espacar', title: 'Pesar-se só quando combinado', why: 'Pesagem diária pode aumentar a ansiedade.', how: ['Combine a frequência com sua equipe.', 'Se a pesagem fizer mal, deixe a balança de lado.'], goal: 'Seguir o combinado com a equipe.' },
  ];
}

function strengths(o: Overview): string[] {
  if (o.block) return [];
  const { body: c, rate, profile: p, goal } = o;
  const out: string[] = [];
  const good = (key: Metric['key']) => toneOf(o, key) === 'bom';
  if (c.method !== 'estimativa' && good('gordura')) out.push(`Gordura corporal na faixa saudável: ${num(c.fatPct)}%.`);
  if (c.method !== 'estimativa' && good('magra')) out.push(`Massa magra ${bandOf(leanRuler(p.sex), c.ffmi).label.toLowerCase()} para a sua altura: ${num(c.leanKg)} kg.`);
  if (good('visceral')) out.push(`Gordura visceral normal: índice ${num(c.visceral!, 0)}.`);
  if (o.tapeCheck?.waistHeight && o.tapeCheck.waistHeight < 0.5) out.push('Cintura abaixo de metade da altura.');
  if (good('imc')) out.push(`IMC adequado: ${num(c.bmi)}.`);
  if (rate && goal === 'perder' && rate.kgPerWeek < -0.1 && rate.kgPerWeek > -0.012 * c.weightKg) out.push(`Peso caindo em ritmo seguro: ${num(-rate.kgPerWeek)} kg por semana.`);
  if (rate && goal === 'ganhar' && rate.kgPerWeek > 0.05 && rate.kgPerWeek < 0.5) out.push(`Peso subindo no ritmo certo: ${num(rate.kgPerWeek)} kg por semana.`);
  if (o.change?.waistCm !== undefined && o.change.waistCm <= -1 && goal !== 'ganhar') out.push(`Cintura ${num(-o.change.waistCm)} cm menor em ${o.change.days} dias.`);
  if (rate && rate.count >= 12) out.push(`${rate.count} pesagens nas últimas 4 semanas: dá para confiar na tendência.`);
  return out.slice(0, 4);
}

function alerts(o: Overview): Alert[] {
  const { body: c, profile: p, rate, age } = o;
  const out: Alert[] = [];
  const has = (x: Profile['conditions'][number]) => p.conditions.includes(x);
  if (has('marcapasso')) out.push({ title: 'Marca-passo ou implante eletrônico', text: 'Não use balança de bioimpedância: ela passa uma corrente fraca pelo corpo. Pese-se em uma balança comum e digite o peso.' });
  if (has('diabetes')) out.push({ title: 'Diabetes', text: 'Se você usa insulina ou remédio para diabetes, combine este plano antes com quem acompanha seu caso. Comer menos carboidrato pode exigir ajuste de dose.' });
  if (has('renal')) out.push({ title: 'Doença renal', text: 'O Prumo não monta dieta neste caso, porque a quantidade certa de proteína, potássio, fósforo, sal e água depende do estágio. Peça um plano a nefrologista ou nutricionista.' });
  if (has('coracao')) out.push({ title: 'Coração e pressão', text: `Peça liberação antes de começar os treinos e mantenha seus remédios como estão: quem ajusta dose é a consulta.${o.diet ? ' Se você tem limite de líquidos ou de sal, ele vale mais que as sugestões daqui.' : ''}` });
  if (o.block) return out;
  if (rate && rate.days >= 14 && rate.kgPerWeek < -0.003 * c.weightKg && (o.goal === 'manter' || o.goal === 'ganhar')) {
    out.push({ title: 'Peso caindo fora do plano', text: o.diet ? `Seu peso cai ${num(-rate.kgPerWeek)} kg por semana e esse não é o objetivo. Vale marcar uma consulta.` : `Seu peso cai ${num(-rate.kgPerWeek)} kg por semana. Se isso não foi combinado com sua equipe de saúde, marque uma consulta.` });
  }
  if (c.bmi < 17) out.push({ title: 'IMC muito baixo', text: 'Abaixo de 17, procure atendimento para investigar a causa antes de seguir qualquer plano.' });
  if (c.bmi >= 35) out.push({ title: 'IMC a partir de 35', text: 'Este plano ajuda, mas funciona melhor com acompanhamento de medicina e nutrição. Peça também exames de glicemia, colesterol e fígado.' });
  const waist = o.tapeCheck && o.tape?.waistCm;
  if ((c.visceral ?? 0) >= 15 || (waist && bandOf(waistRuler(p.sex), waist).tone === 'alerta') || (o.tapeCheck?.waistHeight && bandOf(waistHeightRuler, o.tapeCheck.waistHeight).tone === 'alerta')) {
    out.push({ title: 'Gordura abdominal alta', text: 'Vale medir pressão, glicemia e colesterol, mesmo sem sintomas.' });
  }
  if (age >= 65 && c.ffmi < (p.sex === 'M' ? 17 : 15)) out.push({ title: 'Pouco músculo depois dos 65', text: 'Pouca massa magra nessa idade aumenta o risco de quedas. Leve este relatório a uma consulta.' });
  if (bandOf(bmiRuler(age), c.bmi).tone === 'baixo' && c.bmi >= 17) out.push({ title: 'Peso abaixo do adequado', text: 'Se você não está tentando emagrecer, vale investigar a causa.' });
  return out;
}

/**
 * Compara o começo e o fim do período com médias de até 3 medidas, para diminuir o ruído.
 *
 * Cuidado ao interpretar: nas fórmulas da balança, com impedância igual, cada quilo perdido já
 * sai dividido em cerca de 62% de gordura nos homens e 75% nas mulheres. Só um valor bem abaixo
 * disso diz algo sobre músculo; a cintura é que confirma.
 */
export function change(p: Profile, history: Measurement[], tapes: Tape[] = []): Change | null {
  const last = history.at(-1);
  if (!last) return null;
  const method = bodyOf(p, last).method;
  if (method === 'estimativa') return null;
  const same = history.filter((m) => bodyOf(p, m).method === method);
  if (same.length < 6) return null;
  const from = new Date(same[0].at);
  const to = new Date(same.at(-1)!.at);
  const days = daysBetween(from, to);
  if (days < 14) return null;
  const mean = (ms: Measurement[]) => {
    const b = ms.map((m) => bodyOf(p, m));
    return { w: b.reduce((a, x) => a + x.weightKg, 0) / b.length, f: b.reduce((a, x) => a + x.fatKg, 0) / b.length };
  };
  const a = mean(same.slice(0, 3));
  const b = mean(same.slice(-3));
  const weightKg = b.w - a.w;
  const fatKg = b.f - a.f;
  const leanKg = weightKg - fatKg;

  const waists = tapes
    .filter((t) => t.waistCm && fromDay(t.date).getTime() >= from.getTime() - 7 * DAY && fromDay(t.date).getTime() <= to.getTime() + 2 * DAY)
    .sort((x, y) => x.date.localeCompare(y.date));
  const waistCm = waists.length > 1 ? waists.at(-1)!.waistCm! - waists[0].waistCm! : undefined;
  const slimmer = waistCm !== undefined && waistCm <= -1;

  const kg = (v: number) => `${num(Math.abs(v))} kg`;
  const share = Math.round((fatKg / weightKg) * 100);
  const waist = slimmer ? ` A cintura diminuiu ${num(-waistCm)} cm, o que confirma.` : '';
  let text: string;
  if (weightKg <= -0.8) {
    text =
      share >= 100 ? `Você perdeu ${kg(weightKg)}, e tudo isso foi gordura.${waist}`
      : share >= 50 ? `Dos ${kg(weightKg)} que saíram, cerca de ${kg(fatKg)} eram gordura.${waist || ' Meça a cintura para confirmar: a balança divide isso por estimativa.'}`
      : share >= 20 ? `Dos ${kg(weightKg)} que saíram, só ${kg(fatKg)} eram gordura. Reforce a proteína e o treino de força.`
      : `Você perdeu ${kg(weightKg)}, e quase nada disso foi gordura. Reforce a proteína e o treino de força.`;
  } else if (weightKg >= 0.8) {
    text = leanKg >= weightKg * 0.5
      ? `Dos ${kg(weightKg)} que entraram, ${num(Math.min(leanKg, weightKg))} kg são massa magra.`
      : `Dos ${kg(weightKg)} que entraram, ${num(Math.min(fatKg, weightKg))} kg são gordura.`;
  } else if (fatKg <= -0.6 || slimmer) {
    text = slimmer
      ? `O peso quase não mudou, mas a cintura diminuiu ${num(-waistCm)} cm. É gordura saindo e músculo entrando.`
      : `O peso quase não mudou, mas ${kg(fatKg)} de gordura deram lugar a massa magra.`;
  } else {
    text = 'Peso e composição estáveis no período.';
  }
  return { days: Math.round(days), weightKg, fatKg, leanKg, waistCm, text };
}

/** Uma frase sobre a pesagem de hoje, para evitar susto com oscilação normal. */
function note(o: Overview): string {
  const { latest, previous, goal } = o;
  if (o.block === 'transtorno') return 'Registro guardado. O número de um dia diz pouco sobre você.';
  if (!previous) return 'Este é o seu ponto de partida. A partir da próxima pesagem, o Prumo mostra a direção.';
  const diff = shown(latest.weightKg) - shown(previous.weightKg);
  const days = Math.max(0, (Date.parse(latest.at) - Date.parse(previous.at)) / DAY);
  const when = days < 0.75 ? 'desde a pesagem anterior, hoje' : days < 1.5 ? 'desde ontem' : `em ${Math.round(days)} dias`;
  if (Math.abs(diff) < 0.05) return `Mesmo peso ${when}.`;
  const perDay = Math.abs(diff) / Math.max(days, 1);
  if (perDay > 0.35 && days < 5) {
    const kcal = roundTo(Math.abs(diff) * 7700, 100);
    return diff > 0
      ? `Subiu ${num(diff)} kg ${when}. É água, sal e comida no intestino: para ser gordura, seriam ${num(kcal, 0)} kcal a mais.`
      : `Caiu ${num(-diff)} kg ${when}. Boa parte é água. A tendência conta a história certa.`;
  }
  const good = goal === 'perder' || goal === 'recompor' ? diff < 0 : goal === 'ganhar' ? diff > 0 : null;
  return `${signed(diff)} kg ${when}${good ? ', na direção da sua meta' : ''}.`;
}

export const marginText = (o: Overview): string =>
  o.body.outOfRange
    ? 'Seu corpo está fora da faixa em que estas fórmulas foram testadas. Use os números só para comparar você com você, ao longo do tempo.'
  : o.body.method === 'estimativa'
    ? `Estimativa sem medir: o erro típico é de ${FAT_MARGIN.estimativa} pontos de gordura para mais ou para menos.`
    : `Balanças de bioimpedância erram cerca de ${FAT_MARGIN.bioimpedancia} pontos de gordura para mais ou para menos em relação a exames. A direção ao longo das semanas é mais confiável que o número de um dia.`;

export const fatRulerOf = (o: Overview) => fatRuler(o.profile.sex, o.age);
