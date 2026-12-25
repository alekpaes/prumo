/** Perguntas sobre a pessoa, usadas no começo e em Ajustes. */
import { compose } from '../../core/body/composicao';
import { healthyWeight } from '../../core/body/faixas';
import { AVOID_LABEL, CONDITION_LABEL, DIET_LABEL, GOAL_LABEL, LIMIT_LABEL, ROUTINE_LABEL } from '../../core/io/texto';
import { recommendGoal } from '../../core/plan/energia';
import type { Avoid, Condition, Diet, Goal, Limitation, Measurement, Profile, Routine } from '../../core/types';
import { ageOn, dayKey, num, parseNum } from '../../core/util';
import { Campo, Escolha, Interruptor, Varias, type Opcao } from '../pecas';

export type Form = Omit<Profile, 'sex' | 'heightCm' | 'goal' | 'targetKg'> & { sex?: Profile['sex']; altura: string; goal?: Goal; alvo: string };

export const formVazio: Form = {
  name: '', birth: '', altura: '', conditions: [], pace: 'moderado', alvo: '', routine: 'sentado', trainingDays: 3, place: 'casa', level: 'iniciante',
  limitations: [], diet: 'onivoro', avoid: [], whey: false, meals: 5, cooking: 'pratico',
};
export const formDe = ({ heightCm, targetKg, ...p }: Profile): Form => ({ ...p, altura: num(heightCm, 0), alvo: targetKg ? num(targetKg) : '' });

/** Aceita 176, 1,76 e 1.76. */
export const alturaCm = (t: string): number | undefined => {
  const v = parseNum(t);
  if (v === undefined) return undefined;
  const cm = v < 3 ? v * 100 : v;
  return cm >= 120 && cm <= 220 ? Math.round(cm * 10) / 10 : undefined;
};
export const idade = (birth: string): number | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return undefined;
  const a = ageOn(birth, new Date());
  return a >= 0 && a <= 110 ? a : undefined;
};
const alvoKg = (t: string): number | undefined => {
  const v = parseNum(t);
  return v !== undefined && v >= 35 && v <= 250 ? v : undefined;
};

export function perfilDe(f: Form): Profile | null {
  const heightCm = alturaCm(f.altura);
  if (!f.sex || !heightCm || idade(f.birth) === undefined) return null;
  const { altura: _a, alvo, ...rest } = f;
  return { ...rest, name: f.name.trim(), sex: f.sex, heightCm, goal: f.goal ?? 'manter', targetKg: f.goal === 'manter' ? undefined : alvoKg(alvo) };
}

export interface GrupoProps {
  f: Form;
  set: (patch: Partial<Form>) => void;
  /** Mostra o que falta depois de tentar seguir. */
  cobrar?: boolean;
}

const lista = <T extends string>(labels: Record<T, string>): Opcao<T>[] => (Object.entries(labels) as [T, string][]).map(([v, t]) => ({ v, t }));

export function CamposVoce({ f, set, cobrar }: GrupoProps) {
  return (
    <>
      <Campo rotulo="Como quer que o app chame você?" valor={f.name} onChange={(name) => set({ name })} placeholder="Opcional" maxLength={40} autoComplete="given-name" />
      <Escolha rotulo="Sexo usado nas fórmulas" ajuda="As contas de gordura e músculo mudam com o sexo biológico." fichas valor={f.sex} onChange={(sex) => set({ sex })}
        opcoes={[{ v: 'F', t: 'Feminino' }, { v: 'M', t: 'Masculino' }]} />
      {cobrar && !f.sex && <p className="erro">Escolha uma opção.</p>}
      <Campo rotulo="Data de nascimento" type="date" valor={f.birth} onChange={(birth) => set({ birth })} max={dayKey(new Date())} min="1920-01-01" autoComplete="bday"
        erro={cobrar && idade(f.birth) === undefined ? 'Confira a data.' : undefined} />
      <Campo rotulo="Altura" valor={f.altura} onChange={(altura) => set({ altura })} unidade="cm" inputMode="decimal" placeholder="170"
        erro={cobrar && !alturaCm(f.altura) ? 'Digite a altura em centímetros, entre 120 e 220.' : undefined} />
    </>
  );
}

const DETALHE: Partial<Record<Condition, string>> = {
  marcapasso: 'A balança passa uma corrente fraca pelo corpo, então o peso será digitado.',
  gestante: 'Sem dieta nem meta: só o registro do peso.',
  transtorno: 'O app esconde calorias, notas e números do corpo.',
  renal: 'O app mostra seu corpo e o treino, mas não monta dieta.',
};
export function CamposSaude({ f, set }: GrupoProps) {
  return (
    <Varias<Condition> rotulo="Marque o que se aplica a você" ajuda="Isso muda o plano para ele ser seguro. Se nada se aplica, siga em frente."
      valor={f.conditions} onChange={(conditions) => set({ conditions })}
      opcoes={lista(CONDITION_LABEL).filter((o) => o.v !== 'gestante' || f.sex !== 'M').map((o) => ({ ...o, d: DETALHE[o.v] }))} />
  );
}

const GOAL_TEXT: Record<Goal, string> = {
  perder: 'Comer um pouco menos do que gasta, protegendo o músculo.',
  recompor: 'Peso quase igual, corpo mais firme. Pede treino de força.',
  manter: 'Segurar o que já conquistou.',
  ganhar: 'Comer um pouco mais, com treino de força.',
};
export function CamposObjetivo({ f, set, medida }: GrupoProps & { medida?: Measurement }) {
  const age = idade(f.birth);
  const heightCm = alturaCm(f.altura);
  const corpo = medida && f.sex && age !== undefined && heightCm
    ? compose({ sex: f.sex, age, heightCm, weightKg: medida.weightKg, impedance: medida.impedance, given: medida.given })
    : null;
  const dica = corpo && recommendGoal(f.sex!, age!, corpo);
  const faixa = heightCm && age !== undefined ? healthyWeight(heightCm, age) : null;
  const alvo = alvoKg(f.alvo);
  const abaixo = alvo !== undefined && faixa && alvo < faixa[0];
  const contrario = alvo !== undefined && medida && ((f.goal === 'perder' && alvo >= medida.weightKg) || (f.goal === 'ganhar' && alvo <= medida.weightKg));
  return (
    <>
      <Escolha rotulo="O que você quer agora?" ajuda={dica ? `Pelo seu corpo hoje, a sugestão é ${GOAL_LABEL[dica.goal].toLowerCase()}. ${dica.why}` : undefined} valor={f.goal} onChange={(goal) => set({ goal })}
        opcoes={lista(GOAL_LABEL).map((o) => ({ ...o, d: GOAL_TEXT[o.v], selo: dica?.goal === o.v ? 'Sugerido' : undefined }))} />
      {f.goal && f.goal !== 'manter' && (
        <>
          <Escolha rotulo="Em que ritmo?" valor={f.pace} onChange={(pace) => set({ pace })} opcoes={[
            { v: 'leve', t: 'Leve', d: 'Quase não muda a rotina.' },
            { v: 'moderado', t: 'Moderado', d: 'Equilíbrio entre resultado e conforto.' },
            { v: 'firme', t: 'Firme', d: 'Mais rápido e mais difícil de manter.' },
          ]} />
          {f.goal !== 'recompor' && (
            <Campo rotulo="Peso que você quer alcançar" valor={f.alvo} onChange={(v) => set({ alvo: v })} unidade="kg" inputMode="decimal" placeholder="Deixe em branco para o app sugerir"
              erro={contrario ? 'Esse peso vai na direção contrária do objetivo, então não será usado.' : abaixo ? `Para a sua altura, o mínimo saudável é ${num(faixa![0], 0)} kg.` : undefined}
              ajuda={faixa ? `Faixa saudável para a sua altura: ${num(faixa[0], 0)} a ${num(faixa[1], 0)} kg.` : undefined} />
          )}
        </>
      )}
    </>
  );
}

export function CamposRotina({ f, set }: GrupoProps) {
  return (
    <>
      <Escolha<Routine> rotulo="Como é seu dia, fora do treino?" valor={f.routine} onChange={(routine) => set({ routine })} opcoes={lista(ROUTINE_LABEL)} />
      <Escolha rotulo="Quantos dias por semana você pode treinar?" fichas valor={f.trainingDays} onChange={(trainingDays) => set({ trainingDays })} opcoes={[0, 1, 2, 3, 4, 5, 6].map((v) => ({ v, t: String(v) }))} />
      {f.trainingDays > 0 && (
        <>
          <Escolha rotulo="Onde?" fichas valor={f.place} onChange={(place) => set({ place })} opcoes={[{ v: 'academia', t: 'Academia' }, { v: 'casa', t: 'Em casa' }, { v: 'caminhada', t: 'Só caminhada' }]} />
          <Escolha rotulo="Experiência com treino de força" fichas valor={f.level} onChange={(level) => set({ level })} opcoes={[{ v: 'iniciante', t: 'Começando agora' }, { v: 'intermediario', t: 'Já treino há 6 meses ou mais' }]} />
        </>
      )}
      <Varias<Limitation> rotulo="Alguma dor ou lesão?" ajuda="Os exercícios que forçam essa área ficam de fora." fichas valor={f.limitations} onChange={(limitations) => set({ limitations })} opcoes={lista(LIMIT_LABEL)} />
    </>
  );
}

export function CamposComida({ f, set }: GrupoProps) {
  return (
    <>
      <Escolha<Diet> rotulo="Sua alimentação" fichas valor={f.diet} onChange={(diet) => set({ diet })} opcoes={lista(DIET_LABEL)} />
      <Varias<Avoid> rotulo="O que você não come?" fichas valor={f.avoid} onChange={(avoid) => set({ avoid })} opcoes={lista(AVOID_LABEL)} />
      <Escolha<Profile['meals']> rotulo="Refeições por dia, contando lanches" fichas valor={f.meals} onChange={(meals) => set({ meals })} opcoes={([3, 4, 5, 6] as const).map((v) => ({ v, t: String(v) }))} />
      <Escolha<Profile['cooking']> rotulo="Na cozinha" valor={f.cooking} onChange={(cooking) => set({ cooking })} opcoes={[
        { v: 'pratico', t: 'Cozinhar menos', d: 'O jantar rende o almoço do dia seguinte e os lanches se repetem.' },
        { v: 'variado', t: 'Variar mais', d: 'Pratos diferentes todos os dias.' },
      ]} />
      <div className="campo"><Interruptor rotulo="Uso proteína em pó" detalhe="Ela só entra no cardápio se você ligar." ligado={f.whey} onChange={(whey) => set({ whey })} /></div>
    </>
  );
}
