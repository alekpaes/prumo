/** Treino de força e caminhada para a semana, conforme lugar, nível e limitações. */
import type { Goal, Level, Limitation, Place, Profile } from '../types';
import { clamp, roundTo } from '../util';

type Pattern =
  | 'agachar' | 'quadril' | 'posterior' | 'unilateral' | 'empurrar' | 'ombro' | 'puxar' | 'costas'
  | 'biceps' | 'triceps' | 'panturrilha' | 'core' | 'equilibrio';

export interface Exercise {
  id: string;
  nome: string;
  como: string;
  musculos: string;
  /** Guarda a carga usada. */
  carga: boolean;
  tempo?: boolean;
}

interface Entry extends Exercise {
  pattern: Pattern;
  place: 'academia' | 'casa';
  evita: Limitation[];
  level?: Level;
}

const e = (
  id: string, pattern: Pattern, place: Entry['place'], nome: string, musculos: string, como: string,
  extra: Partial<Pick<Entry, 'evita' | 'carga' | 'tempo' | 'level'>> = {},
): Entry => ({ id, pattern, place, nome, musculos, como, evita: extra.evita ?? [], carga: extra.carga ?? place === 'academia', tempo: extra.tempo, level: extra.level });

/** Em cada padrão, a primeira opção compatível é a usada; as outras servem de troca. */
const LIBRARY: Entry[] = [
  e('leg_press', 'agachar', 'academia', 'Leg press', 'Coxas e glúteos', 'Pés na largura dos ombros. Desça até onde o quadril não sai do encosto.', { evita: ['joelho'] }),
  e('agacho_taca', 'agachar', 'academia', 'Agachamento segurando halter', 'Coxas e glúteos', 'Halter junto ao peito, tronco firme, desça como se fosse sentar.', { evita: ['joelho', 'lombar'] }),
  e('leg_curto', 'agachar', 'academia', 'Leg press com pés altos', 'Glúteos e coxas', 'Pés no alto da plataforma e descida curta, só até onde não dói.'),
  e('agacho_casa', 'agachar', 'casa', 'Agachamento livre', 'Coxas e glúteos', 'Desça como se fosse sentar, joelhos na direção dos pés.', { evita: ['joelho'] }),
  e('sentar_levantar', 'agachar', 'casa', 'Sentar e levantar da cadeira', 'Coxas e glúteos', 'Sem usar as mãos. Se o joelho incomodar, use uma cadeira mais alta.'),

  e('terra_romeno', 'quadril', 'academia', 'Levantamento terra romeno', 'Posterior de coxa e glúteos', 'Joelhos quase esticados, leve o quadril para trás com a coluna reta.', { evita: ['lombar'] }),
  e('elevacao_barra', 'quadril', 'academia', 'Elevação pélvica com barra', 'Glúteos', 'Costas no banco, suba o quadril até alinhar com o tronco e segure 1 segundo.'),
  e('ponte', 'quadril', 'casa', 'Elevação pélvica no chão', 'Glúteos', 'Suba o quadril, segure 2 segundos no alto e desça devagar.'),

  e('mesa_flexora', 'posterior', 'academia', 'Mesa flexora', 'Posterior de coxa', 'Puxe até perto do glúteo e volte em 3 segundos.'),
  e('ponte_uma', 'posterior', 'casa', 'Elevação pélvica com uma perna', 'Glúteos e posterior', 'Uma perna esticada no ar. Faça os dois lados.'),

  e('avanco', 'unilateral', 'academia', 'Avanço com halteres', 'Coxas e glúteos', 'Passo largo, desça reto e alterne as pernas.', { evita: ['joelho'] }),
  e('abdutora', 'unilateral', 'academia', 'Cadeira abdutora', 'Lateral do glúteo', 'Tronco levemente à frente, abra e volte devagar.'),
  e('degrau', 'unilateral', 'casa', 'Subir no degrau', 'Coxas e glúteos', 'Suba apoiando o pé inteiro e desça controlando.', { evita: ['joelho'] }),
  e('abducao_chao', 'unilateral', 'casa', 'Abdução deitado de lado', 'Lateral do glúteo', 'Perna de cima esticada, suba até a altura do quadril.'),

  e('supino_halter', 'empurrar', 'academia', 'Supino com halteres', 'Peito e tríceps', 'Desça até a linha do peito, cotovelos a 45 graus do corpo.', { evita: ['ombro'] }),
  e('supino_maquina', 'empurrar', 'academia', 'Supino na máquina', 'Peito e tríceps', 'Pegada neutra se houver, sem travar os cotovelos.'),
  e('flexao', 'empurrar', 'casa', 'Flexão de braço', 'Peito e tríceps', 'Corpo em linha reta. Se faltar força, apoie os joelhos.', { evita: ['ombro'], level: 'intermediario' }),
  e('flexao_inclinada', 'empurrar', 'casa', 'Flexão com as mãos na mesa', 'Peito e tríceps', 'Mãos numa mesa firme. Quanto mais baixa, mais difícil.', { evita: ['ombro'] }),
  e('flexao_parede', 'empurrar', 'casa', 'Flexão na parede', 'Peito e tríceps', 'Dê um passo para trás e desça até o nariz quase tocar a parede.'),

  e('desenvolvimento', 'ombro', 'academia', 'Desenvolvimento com halteres', 'Ombros', 'Costas apoiadas no banco, suba sem encostar os halteres.', { evita: ['ombro', 'lombar'] }),
  e('elevacao_lateral', 'ombro', 'academia', 'Elevação lateral', 'Ombros', 'Suba só até a altura dos ombros, cotovelos levemente dobrados.', { evita: ['ombro'] }),
  e('rotacao_polia', 'ombro', 'academia', 'Rotação externa na polia', 'Estabilizadores do ombro', 'Cotovelo colado no corpo, carga leve, sem dor.'),
  e('elevacao_garrafa', 'ombro', 'casa', 'Elevação lateral com garrafas', 'Ombros', 'Garrafas de 500 ml a 1,5 L, suba até a altura dos ombros.', { evita: ['ombro'], carga: true }),
  e('rotacao_casa', 'ombro', 'casa', 'Rotação externa deitado de lado', 'Estabilizadores do ombro', 'Cotovelo dobrado colado no corpo, garrafa leve, sem dor.'),

  e('remada_apoio', 'puxar', 'academia', 'Remada com apoio no peito', 'Costas e bíceps', 'Puxe com os cotovelos e junte as escápulas no fim.'),
  e('remada_baixa', 'puxar', 'academia', 'Remada baixa', 'Costas e bíceps', 'Tronco parado, puxe até o umbigo.', { evita: ['lombar'] }),
  e('remada_mochila', 'puxar', 'casa', 'Remada com mochila', 'Costas e bíceps', 'Uma mão apoiada na cadeira, puxe a mochila com peso até a cintura.', { carga: true }),

  e('puxada', 'costas', 'academia', 'Puxada alta', 'Costas', 'Barra à frente, até a altura do queixo, peito aberto.'),
  e('toalha', 'costas', 'casa', 'Puxada de toalha em isometria', 'Costas', 'Toalha acima da cabeça, puxe as pontas para fora com força, sem soltar.', { tempo: true, evita: ['ombro'] }),
  e('super_homem', 'costas', 'casa', 'Braços e pernas opostos em quatro apoios', 'Costas e core', 'Estique braço e perna opostos, segure 2 segundos e troque.'),

  e('rosca', 'biceps', 'academia', 'Rosca com halteres', 'Bíceps', 'Cotovelos parados ao lado do corpo.'),
  e('rosca_mochila', 'biceps', 'casa', 'Rosca com mochila', 'Bíceps', 'Segure pela alça de cima e controle a descida.', { carga: true }),
  e('triceps_polia', 'triceps', 'academia', 'Tríceps na polia', 'Tríceps', 'Cotovelos colados no corpo, estenda até o fim.'),
  e('triceps_mesa', 'triceps', 'casa', 'Flexão fechada na mesa', 'Tríceps', 'Mãos próximas, cotovelos raspando o corpo.', { evita: ['ombro'] }),
  e('triceps_garrafa', 'triceps', 'casa', 'Tríceps com garrafa deitado', 'Tríceps', 'Braço apontado para o teto, dobre só o cotovelo.', { carga: true }),

  e('panturrilha_acad', 'panturrilha', 'academia', 'Panturrilha em pé', 'Panturrilhas', 'Suba o máximo, segure 1 segundo e desça bem.'),
  e('panturrilha_casa', 'panturrilha', 'casa', 'Panturrilha no degrau', 'Panturrilhas', 'Segure no corrimão e desça o calcanhar abaixo do degrau.'),

  e('prancha', 'core', 'academia', 'Prancha', 'Abdômen', 'Corpo reto, glúteos contraídos, respirando.', { tempo: true, carga: false, evita: ['ombro'] }),
  e('inseto', 'core', 'academia', 'Inseto morto', 'Abdômen', 'De costas, desça braço e perna opostos sem tirar a lombar do chão.', { carga: false }),
  e('prancha_casa', 'core', 'casa', 'Prancha', 'Abdômen', 'Corpo reto, glúteos contraídos, respirando.', { tempo: true, evita: ['ombro'] }),
  e('inseto_casa', 'core', 'casa', 'Inseto morto', 'Abdômen', 'De costas, desça braço e perna opostos sem tirar a lombar do chão.'),
  e('um_pe', 'equilibrio', 'casa', 'Ficar em um pé só', 'Equilíbrio', 'Perto de uma parede. Quando ficar fácil, feche os olhos.', { tempo: true }),
];

export interface WorkoutItem {
  ex: Exercise;
  sets: number;
  reps: string;
  restSec: number;
}
export interface Workout {
  id: string;
  nome: string;
  foco: string;
  minutes: number;
  items: WorkoutItem[];
}
export interface TrainingPlan {
  /** De segunda a domingo: id do treino ou null. */
  week: (string | null)[];
  workouts: Workout[];
  walk: { minutes: number; days: boolean[]; how: string; next: string; pace: 'rápido' | 'confortável' };
  /** Passos por dia; 0 quando não convém sugerir um número. */
  steps: number;
  /** Vazio quando não há treino de força. */
  progression: string;
  notes: string[];
}

type Split = { nome: string; foco: string; list: Pattern[] };
const FULL_A: Split = { nome: 'Treino A', foco: 'Corpo inteiro', list: ['agachar', 'empurrar', 'puxar', 'quadril', 'ombro', 'core'] };
const FULL_B: Split = { nome: 'Treino B', foco: 'Corpo inteiro', list: ['quadril', 'costas', 'unilateral', 'empurrar', 'biceps', 'triceps', 'core'] };
const FULL_C: Split = { nome: 'Treino C', foco: 'Corpo inteiro', list: ['agachar', 'puxar', 'ombro', 'posterior', 'panturrilha', 'core'] };
const UPPER_A: Split = { nome: 'Superior A', foco: 'Peito, costas e braços', list: ['empurrar', 'puxar', 'ombro', 'costas', 'biceps', 'triceps'] };
const LOWER_A: Split = { nome: 'Inferior A', foco: 'Pernas e abdômen', list: ['agachar', 'quadril', 'posterior', 'panturrilha', 'core'] };
const UPPER_B: Split = { nome: 'Superior B', foco: 'Costas, ombros e braços', list: ['costas', 'empurrar', 'puxar', 'ombro', 'triceps', 'biceps'] };
const LOWER_B: Split = { nome: 'Inferior B', foco: 'Glúteos e abdômen', list: ['quadril', 'unilateral', 'agachar', 'posterior', 'core'] };

const SPLIT: Record<number, { list: Split[]; days: number[] }> = {
  1: { list: [FULL_A], days: [2] },
  2: { list: [FULL_A, FULL_B], days: [0, 3] },
  3: { list: [FULL_A, FULL_B, FULL_C], days: [0, 2, 4] },
  4: { list: [UPPER_A, LOWER_A, UPPER_B, LOWER_B], days: [0, 1, 3, 4] },
  5: { list: [UPPER_A, LOWER_A, UPPER_B, LOWER_B, FULL_C], days: [0, 1, 2, 4, 5] },
  6: { list: [UPPER_A, LOWER_A, UPPER_B, LOWER_B, FULL_A, FULL_C], days: [0, 1, 2, 3, 4, 5] },
};

const BIG: ReadonlySet<Pattern> = new Set<Pattern>(['agachar', 'quadril', 'empurrar', 'puxar', 'costas', 'unilateral']);

type Need = Pick<Profile, 'level' | 'limitations'>;
const options = (pattern: Pattern, place: Entry['place'], p: Need): Entry[] =>
  LIBRARY.filter(
    (x) => x.pattern === pattern && x.place === place && !x.evita.some((l) => p.limitations.includes(l)) && !(x.level === 'intermediario' && p.level === 'iniciante'),
  );

const strip = ({ id, nome, como, musculos, carga, tempo }: Entry): Exercise => ({ id, nome, como, musculos, carga, tempo });

/** Exercícios que servem no lugar deste, respeitando as limitações. */
export function alternatives(id: string, p: Need): Exercise[] {
  const cur = LIBRARY.find((x) => x.id === id);
  if (!cur) return [];
  return options(cur.pattern, cur.place, p).filter((x) => x.id !== id).map(strip);
}

export const exerciseById = (id: string): Exercise | undefined => {
  const x = LIBRARY.find((y) => y.id === id);
  return x && strip(x);
};

function build(split: Split, id: string, place: Entry['place'], p: Profile, age: number, turn: number): Workout {
  const novice = p.level === 'iniciante';
  const careful = age >= 60 || p.conditions.includes('coracao');
  const patterns = age >= 60 ? [...split.list, 'equilibrio' as const] : split.list;
  const items = patterns.flatMap((pattern): WorkoutItem[] => {
    const pool = options(pattern, pattern === 'equilibrio' ? 'casa' : place, p);
    // Quem já treina alterna entre variações do mesmo movimento.
    const ex = pool[novice ? 0 : turn % Math.min(2, pool.length || 1)] ?? pool[0];
    if (!ex) return [];
    const big = BIG.has(pattern);
    const sets = pattern === 'equilibrio' ? 2 : novice || careful ? 3 : big ? 4 : 3;
    const reps = ex.tempo ? '20 a 40 s' : careful || place === 'casa' ? '10 a 15' : big ? (novice ? '8 a 12' : '6 a 10') : '10 a 15';
    return [{ ex: strip(ex), sets, reps, restSec: big ? 90 : 60 }];
  });
  const work = items.reduce((a, x) => a + x.sets * (40 + x.restSec), 0);
  return { id, nome: split.nome, foco: split.foco, items, minutes: roundTo(work / 60 + 6, 5) };
}

/** `goal` é o objetivo em vigor, que pode diferir do escolhido por segurança. */
export function trainingPlan(p: Profile, age: number, goal: Goal = p.goal): TrainingPlan {
  const pregnant = p.conditions.includes('gestante');
  const eating = p.conditions.includes('transtorno');
  const heart = p.conditions.includes('coracao');
  const gentle = pregnant || eating || heart || age >= 65;
  const walkOnly = p.place === 'caminhada';
  const place: Entry['place'] = p.place === 'academia' ? 'academia' : 'casa';
  // Caminhar não preserva músculo sozinho: duas sessões curtas em casa entram junto.
  const wantedDays = walkOnly ? Math.min(2, Math.max(1, p.trainingDays - 1)) : p.trainingDays;
  // Na gestação a ficha de força precisa vir de quem acompanha; com transtorno alimentar, menos é mais.
  const strengthDays = pregnant ? 0 : eating ? Math.min(3, wantedDays) : wantedDays;
  const split = SPLIT[Math.min(6, Math.max(0, strengthDays))];
  const workouts = split ? split.list.map((s, i) => build(s, `${p.place}-${i}`, place, p, age, i)) : [];
  const week: (string | null)[] = Array<string | null>(7).fill(null);
  split?.days.forEach((d, i) => { week[d] = workouts[i].id; });

  const losing = !pregnant && !eating && (goal === 'perder' || goal === 'recompor');
  const total = walkOnly ? 180 : losing ? 150 : 100;
  // Caminhada nos dias sem força; sobrando mais de cinco, o fim de semana vira descanso.
  const free = week.filter((x) => x === null).length;
  const wanted = Math.min(free, eating ? 2 : walkOnly ? Math.max(3, p.trainingDays) : losing ? 5 : 4);
  let left = wanted;
  const days = week.map((x) => x === null && left-- > 0);
  const minutes = clamp(roundTo(total / Math.max(1, wanted), 5), 20, gentle ? 30 : 45);
  const start = gentle ? 15 : p.level === 'iniciante' ? Math.max(15, minutes - 10) : minutes;
  return {
    week,
    workouts,
    walk: {
      minutes: start,
      days,
      pace: gentle ? 'confortável' : 'rápido',
      how: gentle ? 'Passo confortável, em que dá para conversar sem perder o fôlego.' : 'Passo rápido, mas ainda dando para conversar.',
      next: eating ? '' : pregnant ? 'Aumente só com o aval do pré-natal.'
        : start < minutes ? `Some 5 minutos por semana até chegar a ${minutes} minutos.` : 'Quando ficar fácil, inclua subidas ou some 5 minutos.',
    },
    steps: pregnant || eating || heart ? 0 : p.routine === 'sentado' ? 7500 : p.routine === 'misto' ? 8500 : 10000,
    progression: !workouts.length ? ''
      : place === 'academia'
        ? 'Escolha uma carga em que você pare podendo fazer mais 2 ou 3 repetições. Quando fizer o máximo de repetições em todas as séries, suba 2 kg (braços) ou 5 kg (pernas).'
        : 'Quando fizer o máximo de repetições em todas as séries, deixe mais difícil: mais peso na mochila, descida mais lenta ou apoio mais baixo.',
    notes: [
      ...(pregnant ? [
        'Antes de começar, confirme no pré-natal se você pode se exercitar.',
        'Treino de força também faz bem na gestação, com uma ficha feita para você.',
        'Pare e procure atendimento se tiver sangramento, perda de líquido, contrações, tontura ou dor no peito.',
      ] : []),
      ...(eating ? ['Combine com sua equipe de saúde quanto treinar. Descanso faz parte do plano.'] : []),
      ...(workouts.length ? ['Aqueça 5 minutos e faça a primeira série de cada exercício bem leve.'] : []),
      ...(heart ? ['Peça liberação à sua equipe de cardiologia antes de começar. Pare se sentir dor no peito, tontura ou falta de ar fora do normal.'] : []),
      ...(p.conditions.includes('diabetes') ? ['Tenha um carboidrato rápido por perto e meça a glicemia antes e depois dos primeiros treinos.'] : []),
      ...(p.limitations.length && workouts.length ? ['Os exercícios que costumam forçar a área que você marcou ficaram de fora. Dor que piora de um treino para o outro pede avaliação.'] : []),
    ],
  };
}

export const PLACE_LABEL: Record<Place, string> = { academia: 'Academia', casa: 'Em casa', caminhada: 'Caminhada' };
