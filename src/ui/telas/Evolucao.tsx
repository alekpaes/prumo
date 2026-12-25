/** Gráficos, ritmo, fita métrica e histórico. */
import { useMemo, useState } from 'react';
import { trend } from '../../core/body/tendencia';
import { reviewIn } from '../../core/plan/revisao';
import { metricDigits, metricLabel, metricUnit, metricValue, METRIC_ORDER, type MetricKey } from '../../core/report/metricas';
import { bodyOf, duration, kcalAdjustOf, type Overview } from '../../core/report/relatorio';
import type { Measurement, Tape } from '../../core/types';
import { clock, DAY, dayKey, fromDay, fullDate, num, parseNum, shortDate, signed, uid, weekIndex, WEEKDAYS_SHORT } from '../../core/util';
import { useAcoes, type Medida } from '../acoes';
import { GraficoTempo, type Ponto } from '../grafico';
import { Icone } from '../icones';
import { update, useStore, type Derived } from '../loja';
import { avisar, Botao, Campo, Folha, nb } from '../pecas';
import { Topo } from '../Topo';
import { Digitar } from './Digitar';

const PERIODOS = [{ v: 30, t: '30 dias' }, { v: 90, t: '90 dias' }, { v: 365, t: '1 ano' }, { v: 0, t: 'Tudo' }] as const;

/** Um ponto por dia; em períodos longos, um por semana, para a linha continuar legível. */
function resumir(pontos: Ponto[]): Ponto[] {
  const dias = new Map(pontos.map((p) => [dayKey(new Date(p.at)), p]));
  const porDia = [...dias.values()];
  if (porDia.length <= 150) return porDia;
  const semanas = new Map<number, Ponto[]>();
  for (const p of porDia) {
    const s = Math.floor((p.at - weekIndex(new Date(p.at)) * DAY) / (7 * DAY));
    semanas.set(s, [...(semanas.get(s) ?? []), p]);
  }
  return [...semanas.values()].map((ps) => ({ at: ps.at(-1)!.at, v: ps.reduce((a, p) => a + p.v, 0) / ps.length, linha: ps.at(-1)!.linha }));
}

function serie(o: Overview, tapes: Tape[], medida: Medida): Ponto[] {
  if (medida === 'cintura') {
    return tapes.filter((t) => t.waistCm).sort((a, b) => a.date.localeCompare(b.date)).map((t) => ({ at: fromDay(t.date).getTime(), v: t.waistCm! }));
  }
  const pontos = o.history.flatMap((m) => {
    const c = bodyOf(o.profile, m);
    const v = c.method === 'estimativa' && medida !== 'peso' && medida !== 'imc' ? undefined : metricValue(medida, c);
    return v === undefined ? [] : [{ at: Date.parse(m.at), v }];
  });
  if (metricDigits(medida) === 0) return pontos;
  const suave = trend(pontos.map((p) => ({ at: new Date(p.at).toISOString(), weightKg: p.v })));
  return pontos.map((p, i) => ({ ...p, linha: suave[i].trendKg }));
}

/** Medidas de um registro, com correção e exclusão. */
function Registro({ o, m, onClose }: { o: Overview; m: Measurement; onClose: () => void }) {
  const [apagando, setApagando] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const c = bodyOf(o.profile, m);
  const quando = new Date(m.at);
  const origem = { balanca: 'Lido da balança', manual: 'Digitado', importado: 'Importado', exemplo: 'Exemplo' }[m.source];
  if (corrigindo) {
    return <Digitar inicial={m} onClose={() => setCorrigindo(false)} onSalvar={(novo) => { update((s) => ({ ...s, measurements: s.measurements.map((x) => (x.id === m.id ? { ...novo, source: m.source } : x)) })); avisar('Registro corrigido'); onClose(); }} />;
  }
  return (
    <Folha titulo={fullDate(quando)} onClose={onClose}>
      <p className="suave">{clock(quando)}. {origem}{c.method === 'estimativa' ? ', só o peso' : ''}.</p>
      <dl className="ficha">
        {METRIC_ORDER.filter((k) => (c.method !== 'estimativa' && !o.limited) || k === 'peso' || (k === 'imc' && !o.limited)).map((k) => {
          const v = metricValue(k, c);
          const u = metricUnit(k);
          return v === undefined ? null : <div key={k}><dt>{metricLabel(k)}</dt><dd>{num(v, metricDigits(k))}{u === '%' ? '%' : u ? ` ${u}` : ''}</dd></div>;
        })}
        {m.impedance !== undefined && !o.limited && <div><dt>Impedância</dt><dd>{num(m.impedance, 0)} Ω</dd></div>}
      </dl>
      {apagando ? (
        <div className="caixa pilha">
          <p>Apagar este registro? Não dá para desfazer.</p>
          <div className="acoes colunas">
            <Botao tipo="perigo" onClick={() => { update((s) => ({ ...s, measurements: s.measurements.filter((x) => x.id !== m.id) })); avisar('Registro apagado'); onClose(); }}>Apagar</Botao>
            <Botao tipo="linha" onClick={() => setApagando(false)}>Manter</Botao>
          </div>
        </div>
      ) : (
        <div className="acoes colunas">
          {(m.source === 'manual' || m.source === 'importado') && <Botao tipo="linha" onClick={() => setCorrigindo(true)}>Corrigir</Botao>}
          {o.history.length > 1 && <Botao tipo="linha" icone="lixo" onClick={() => setApagando(true)}>Apagar</Botao>}
        </div>
      )}
    </Folha>
  );
}

const PARTES = [
  { k: 'waistCm', t: 'Cintura', como: 'Na altura do umbigo, depois de soltar o ar, sem apertar.', lo: 40, hi: 220 },
  { k: 'hipCm', t: 'Quadril', como: 'Na parte mais larga.', lo: 50, hi: 220 },
  { k: 'neckCm', t: 'Pescoço', como: 'Logo abaixo do pomo de adão ou no meio do pescoço.', lo: 20, hi: 70 },
] as const;

export function Fita({ onClose }: { onClose: () => void }) {
  const [v, setV] = useState<Partial<Record<(typeof PARTES)[number]['k'], string>>>({});
  const [erros, setErros] = useState<Record<string, string>>({});
  const [dia, setDia] = useState(dayKey(new Date()));
  const salvar = () => {
    const nova: Tape = { id: uid(), date: dia };
    const e: Record<string, string> = {};
    for (const p of PARTES) {
      if (!v[p.k]?.trim()) continue;
      const n = parseNum(v[p.k]!);
      if (n === undefined || n < p.lo || n > p.hi) e[p.k] = `Digite um valor entre ${p.lo} e ${p.hi} cm.`;
      else nova[p.k] = n;
    }
    if (!Object.keys(e).length && !PARTES.some((p) => nova[p.k])) e.waistCm = 'Preencha pelo menos a cintura.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > dayKey(new Date())) e.dia = 'Confira a data.';
    setErros(e);
    if (Object.keys(e).length) return;
    update((s) => ({ ...s, tapes: [...s.tapes.filter((t) => t.date !== dia), nova] }));
    avisar('Medidas guardadas');
    onClose();
  };
  return (
    <Folha titulo="Fita métrica" onClose={onClose} rodape={<Botao largo onClick={salvar}>Guardar</Botao>}>
      {PARTES.map((p) => (
        <Campo key={p.k} rotulo={p.t} valor={v[p.k] ?? ''} onChange={(x) => setV({ ...v, [p.k]: x })} unidade="cm" inputMode="decimal" ajuda={p.como} erro={erros[p.k]} />
      ))}
      <Campo rotulo="Dia" type="date" valor={dia} onChange={setDia} max={dayKey(new Date())} erro={erros.dia} />
    </Folha>
  );
}

export function Evolucao({ d, medida, onMedida }: { d: Derived; medida: Medida; onMedida: (m: Medida) => void }) {
  const { state } = useStore();
  const a = useAcoes();
  const { overview: o } = d;
  const oculto = o.block === 'transtorno';
  const [periodo, setPeriodo] = useState<number>(90);
  const [quantos, setQuantos] = useState(8);
  const [aberto, setAberto] = useState<string | null>(null);

  const disponiveis = useMemo(() => {
    const todas = (['peso', 'gordura', 'magra', 'musculo', 'cintura', 'visceral', 'agua', 'imc'] as Medida[]);
    return todas.filter((k) => (o.limited ? k === 'peso' : k === 'peso' || serie(o, state.tapes, k).length > 0));
  }, [o, state.tapes]);
  const atual = disponiveis.includes(medida) ? medida : 'peso';
  const completa = useMemo(() => serie(o, state.tapes, atual), [o, state.tapes, atual]);
  const desde = periodo ? Date.now() - periodo * DAY : 0;
  const noPeriodo = resumir(completa.filter((p) => p.at >= desde));
  // Sem nada no período, mostra tudo em vez de uma área vazia.
  const pontos = noPeriodo.length ? noPeriodo : resumir(completa);

  const nome = atual === 'cintura' ? 'Cintura' : metricLabel(atual as MetricKey);
  const unidade = atual === 'cintura' ? 'cm' : metricUnit(atual as MetricKey);
  const digitos = atual === 'cintura' ? 1 : metricDigits(atual as MetricKey);
  const meta = o.limited ? undefined
    : atual === 'peso' && o.goal !== 'manter' ? { v: o.targets.goalKg, nome: 'Meta' }
    : atual === 'gordura' ? { v: o.targets.fatPct, nome: 'Alvo' }
    : atual === 'cintura' ? { v: o.profile.heightCm / 2, nome: 'Limite' }
    : undefined;

  const faltam = reviewIn(state, new Date());
  const ajuste = kcalAdjustOf(state);
  const registros = [...o.history].reverse();
  const fitas = [...state.tapes].sort((x, y) => y.date.localeCompare(x.date));
  const escolhido = registros.find((m) => m.id === aberto);

  return (
    <>
      <Topo titulo="Evolução" sub={`${registros.length} ${registros.length === 1 ? 'pesagem' : 'pesagens'} desde ${fullDate(new Date(o.history[0].at))}`} />
      <main className="miolo">
        {!oculto && (
          <section>
            {disponiveis.length > 1 && (
              <div className="rolagem fichas" role="group" aria-label="Medida do gráfico">
                {disponiveis.map((k) => <button key={k} type="button" className="ficha" aria-pressed={k === atual} onClick={() => onMedida(k)}>{k === 'cintura' ? 'Cintura' : metricLabel(k)}</button>)}
              </div>
            )}
            <div className="grafico-topo">
              <h2>{nome}</h2>
              <div className="periodos" role="group" aria-label="Período">
                {PERIODOS.map((p) => <button key={p.v} type="button" aria-pressed={p.v === periodo} onClick={() => setPeriodo(p.v)}>{p.t}</button>)}
              </div>
            </div>
            <GraficoTempo key={`${atual}-${periodo}`} nome={nome} pontos={pontos} unidade={unidade} digitos={digitos} meta={meta} />
            {pontos.length > 1 && pontos[0].linha !== undefined && <p className="ajuda">A linha é a tendência: ela ignora o sobe e desce de água e sal. Os pontos claros são as pesagens de cada dia.</p>}
          </section>
        )}

        {!o.limited && (
          <section className="pilha">
            <h2>Ritmo</h2>
            {o.rate ? (
              <p>Nas últimas 4 semanas, <strong>{signed(o.rate.kgPerWeek, 2)} kg por semana</strong>. {!o.diet ? 'O peso certo para você é assunto da consulta.' : o.goal === 'manter' ? 'O plano é manter o peso.' : `O plano espera ${signed(o.energy.kgPerWeek, 2)}.`}</p>
            ) : (
              <p>Com 4 pesagens espalhadas por 7 dias, o Prumo já calcula o seu ritmo.</p>
            )}
            {o.projection.weeks && <p>{nb(`Seguindo o plano, a meta de ${num(o.targets.goalKg)} kg fica a cerca de ${duration(o.projection.weeks)}.`)}</p>}
            {o.change && <p>{nb(o.change.text)}</p>}
            {o.diet && (faltam === 0
              ? <Botao onClick={a.revisao}>Fazer a revisão da semana</Botao>
              : <p className="ajuda">Próxima revisão {faltam === 1 ? 'amanhã' : `em ${faltam} dias`}. Ela compara o ritmo com o esperado e ajusta as calorias.</p>)}
            {state.reviews.length > 0 && (
              <ul className="lista historico">
                {[...state.reviews].reverse().slice(0, 4).map((r) => <li key={r.id}><span className="suave">{shortDate(fromDay(r.date))}</span><span>{r.summary}</span></li>)}
              </ul>
            )}
            {o.diet && ajuste !== 0 && <p className="ajuda">Ajuste em vigor: {signed(ajuste, 0)} kcal por dia.</p>}
          </section>
        )}

        {!o.limited && (
          <section className="pilha">
            <h2>Fita métrica</h2>
            {fitas.length > 0 ? (
              <>
                {o.tapeCheck?.fatPct !== undefined && o.body.method !== 'estimativa' && (
                  <p>Pela fita, sua gordura seria de {num(o.tapeCheck.fatPct, 0)}%. A balança marcou {num(o.body.fatPct, 0)}%. {Math.abs(o.tapeCheck.fatPct - o.body.fatPct) <= 5 ? 'Os dois contam a mesma história.' : 'A diferença é grande: confie mais na direção do que no número.'}</p>
                )}
                <div className="tabela-rolagem">
                  <table>
                    <thead><tr><th>Data</th><th>Cintura</th><th>Quadril</th><th>Pescoço</th><th><span className="so-leitor">Apagar</span></th></tr></thead>
                    <tbody>
                      {fitas.map((t) => (
                        <tr key={t.id}>
                          <td>{shortDate(fromDay(t.date))}</td>
                          {[t.waistCm, t.hipCm, t.neckCm].map((x, i) => <td key={i}>{x ? num(x) : '–'}</td>)}
                          <td><button type="button" className="apagar" aria-label={`Apagar medidas de ${shortDate(fromDay(t.date))}`} onClick={() => { update((s) => ({ ...s, tapes: s.tapes.filter((y) => y.id !== t.id) })); avisar('Medidas apagadas'); }}><Icone nome="lixo" tamanho={18} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : <p>A cintura mostra progresso quando o peso não mexe. Para a sua altura, o limite é {num(o.profile.heightCm / 2, 0)} cm.</p>}
            <Botao tipo="linha" icone="fita" onClick={a.fita}>Anotar medidas</Botao>
          </section>
        )}

        <section>
          <h2>Histórico</h2>
          <ul className="lista historico">
            {registros.slice(0, quantos).map((m) => {
              const c = bodyOf(o.profile, m);
              const quando = new Date(m.at);
              return (
                <li key={m.id}>
                  <button type="button" className="linha-botao registro" onClick={() => setAberto(m.id)} disabled={oculto}>
                    <span className="suave">{WEEKDAYS_SHORT[weekIndex(quando)]}, {shortDate(quando)}</span>
                    {oculto ? <span>Registro guardado</span> : <strong>{num(m.weightKg)} kg</strong>}
                    <span className="suave">{!o.limited && c.method !== 'estimativa' ? `${num(c.fatPct)}% gordura` : ''}</span>
                    {!oculto && <Icone nome="seguir" tamanho={18} />}
                  </button>
                </li>
              );
            })}
          </ul>
          {registros.length > quantos && <Botao tipo="texto" onClick={() => setQuantos(quantos + 30)}>Mostrar mais</Botao>}
        </section>
      </main>
      {escolhido && <Registro o={o} m={escolhido} onClose={() => setAberto(null)} />}
    </>
  );
}
