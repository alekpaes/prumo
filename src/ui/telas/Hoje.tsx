/** Tela inicial: o peso na trena e o que fazer hoje. */
import { SLOT_LABEL, SLOT_TIME } from '../../core/plan/pratos';
import { reviewIn } from '../../core/plan/revisao';
import { num, shown, signed, sum, weekIndex } from '../../core/util';
import { useAcoes } from '../acoes';
import { AvisoBluefy } from '../AvisoBluefy';
import { Icone } from '../icones';
import { update, useStore, type Derived } from '../loja';
import { Barra, Botao, BotaoIcone, Check, nb } from '../pecas';
import { TrenaMeta } from '../trena';

const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export const marcarRefeicao = (dia: string, slot: string, feito: boolean): void =>
  update((s) => {
    const chave = `${dia}|${slot}`;
    const resto = s.eaten.filter((x) => x !== chave);
    // Guarda só os últimos meses de marcações.
    return { ...s, eaten: (feito ? [...resto, chave] : resto).slice(-600) };
  });

export const marcarTreino = (dia: string, workoutId: string, feito: boolean): void =>
  update((s) => {
    const resto = s.workouts.filter((w) => !(w.date === dia && w.workoutId === workoutId));
    return { ...s, workouts: feito ? [...resto, { date: dia, workoutId }] : resto };
  });

export function Hoje({ d }: { d: Derived }) {
  const { state, today } = useStore();
  const a = useAcoes();
  const { overview: o, menu, training } = d;
  const agora = new Date();
  const dia = menu.at(weekIndex(agora));
  const oculto = o.block === 'transtorno';
  const inicio = o.history[0].weightKg;
  const meta = o.limited || o.goal === 'manter' ? undefined : o.targets.goalKg;
  const feita = (slot: string) => state.eaten.includes(`${today}|${slot}`);
  const comido = sum((dia?.meals ?? []).filter((m) => feita(m.slot)).map((m) => m.total.kcal));
  const treinoId = training.week[weekIndex(agora)];
  const treino = training.workouts.find((w) => w.id === treinoId);
  const anda = training.walk.days[weekIndex(agora)];
  const fez = (id: string) => state.workouts.some((w) => w.date === today && w.workoutId === id);
  const prioridade = o.priorities[0];
  const revisar = !o.limited && o.diet && reviewIn(state, agora) === 0;
  const gordura = o.metrics.find((m) => m.key === 'gordura');
  const medido = o.body.method !== 'estimativa';
  const ja = shown(inicio) - shown(o.latest.weightKg);
  const falta = meta === undefined ? 0 : Math.abs(shown(o.latest.weightKg) - shown(meta));

  return (
    <>
      <header className="topo inicio">
        <div className="miolo">
          <div>
            <h1 className="marca">Prumo</h1>
            <p>{DIAS[weekIndex(agora)]}, {agora.getDate()} de {MESES[agora.getMonth()]}</p>
          </div>
          <BotaoIcone nome="ajustes" rotulo="Ajustes" onClick={a.ajustes} />
        </div>
        <div className="miolo heroi">
          {oculto ? (
            <p className="heroi-frase">{state.profile?.name ? `Olá, ${state.profile.name}.` : 'Olá.'} Um dia de cada vez.</p>
          ) : (
            <>
              <p className="visor"><b>{num(o.latest.weightKg)}</b> kg</p>
              {!o.limited && (
                <dl className="heroi-dados">
                  {gordura && <div><dt>{medido ? 'Gordura' : 'Gordura estimada'}</dt><dd>{gordura.text}%</dd></div>}
                  {o.rate && <div><dt>Por semana</dt><dd>{signed(o.rate.kgPerWeek, 2)} kg</dd></div>}
                </dl>
              )}
            </>
          )}
        </div>
        <div className="miolo">
          <p className="nota">{nb(o.note)}</p>
        </div>
        <div className="miolo heroi-acoes">
          {a.podeLer && <Botao tipo={oculto ? 'linha' : 'cheio'} onClick={a.pesar}>Pesar agora</Botao>}
          <Botao tipo={oculto || a.podeLer ? 'linha' : 'cheio'} onClick={a.digitar}>{a.podeLer ? 'Digitar' : 'Registrar peso'}</Botao>
        </div>
        {!oculto && <TrenaMeta agora={o.latest.weightKg} inicio={o.limited ? undefined : inicio} meta={meta} />}
      </header>
      <main className="miolo">
        {state.demo && (
          <div className="caixa faixa-exemplo">
            <p>Você está vendo dados de exemplo.</p>
            <Botao tipo="linha" onClick={a.comecar}>Usar com os meus</Botao>
          </div>
        )}
        {!state.demo && !state.profile?.conditions.includes('marcapasso') && <AvisoBluefy temDados />}
        {meta !== undefined && Math.abs(ja) >= 0.3 && falta >= 0.3 && Math.sign(ja) === Math.sign(o.latest.weightKg - meta) && (
          <p className="caminho">{num(Math.abs(ja))} kg {ja > 0 ? 'já foram' : 'já vieram'}, {falta < 1.95 && falta >= 0.95 ? 'falta' : 'faltam'} {num(falta)} kg.</p>
        )}
        {revisar && (
          <div className="caixa revisao-chamada">
            <h3>Hora da revisão da semana</h3>
            <p>Uma pergunta só. O Prumo compara o ritmo com o esperado e ajusta as calorias se precisar.</p>
            <Botao onClick={a.revisao}>Fazer a revisão</Botao>
          </div>
        )}
        {dia && <section>
          <div className="linha-titulo">
            <h2>Hoje no prato</h2>
            {!o.limited && <span className="suave">{num(comido, 0)} de {num(dia.total.kcal, 0)} kcal</span>}
          </div>
          {!o.limited && <Barra valor={comido} total={dia.total.kcal} rotulo={`${num(comido, 0)} de ${num(dia.total.kcal, 0)} calorias do dia`} tom="bom" />}
          <ul className="lista refeicoes">
            {dia.meals.map((m) => (
              <li key={m.slot} className={feita(m.slot) ? 'feita' : undefined}>
                <Check feito={feita(m.slot)} rotulo={`${SLOT_LABEL[m.slot]} feito`} onChange={(v) => marcarRefeicao(today, m.slot, v)} />
                <button type="button" className="refeicao" onClick={() => a.ir('dieta')}>
                  <small>{SLOT_LABEL[m.slot]}, {SLOT_TIME[m.slot]}</small>
                  <strong>{m.dish.nome}</strong>
                </button>
                {!o.limited && <span className="suave kcal">{num(m.total.kcal, 0)}</span>}
              </li>
            ))}
          </ul>
          {!o.limited && <p className="ajuda">Água: perto de {num(o.energy.waterMl / 1000)} litros ao longo do dia.</p>}
        </section>}
        <section>
          <h2>Hoje no movimento</h2>
          <ul className="lista refeicoes">
            {treino && (
              <li className={fez(treino.id) ? 'feita' : undefined}>
                <Check feito={fez(treino.id)} rotulo={`${treino.nome} feito`} onChange={(v) => marcarTreino(today, treino.id, v)} />
                <button type="button" className="refeicao" onClick={() => a.ir('treino')}>
                  <small>Treino de força, {treino.minutes} min</small>
                  <strong>{treino.nome}: {treino.foco.toLowerCase()}</strong>
                </button>
                <Icone nome="seguir" tamanho={20} />
              </li>
            )}
            {anda && (
              <li className={fez('caminhada') ? 'feita' : undefined}>
                <Check feito={fez('caminhada')} rotulo="Caminhada feita" onChange={(v) => marcarTreino(today, 'caminhada', v)} />
                <button type="button" className="refeicao" onClick={() => a.ir('treino')}>
                  <small>Caminhada</small>
                  <strong>{training.walk.minutes} minutos em passo {training.walk.pace}</strong>
                </button>
                <Icone nome="seguir" tamanho={20} />
              </li>
            )}
            {!treino && !anda && <li><p>Dia de descanso. O músculo cresce agora, não no treino.</p></li>}
          </ul>
        </section>
        {prioridade && (
          <section>
            <h2>O que mais importa agora</h2>
            <div className="caixa pilha">
              <h3>{prioridade.title}</h3>
              <p>{nb(prioridade.why)}</p>
              <ul className="pontos">{prioridade.how.slice(0, 2).map((h) => <li key={h}>{nb(h)}</li>)}</ul>
              <Botao tipo="texto" onClick={() => a.ir('corpo')}>Ver o relatório completo</Botao>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
