/** Relatório: como está o corpo e o que fazer. */
import { useState } from 'react';
import { fatLimits } from '../../core/body/faixas';
import { sinceText, type Metric } from '../../core/report/metricas';
import { scoreLabel } from '../../core/report/nota';
import { duration, marginText, type Overview } from '../../core/report/relatorio';
import { reportText } from '../../core/io/texto';
import { clock, dayKey, fullDate, num } from '../../core/util';
import { saveFile, shareText } from '../../plataforma/sair';
import { useAcoes } from '../acoes';
import { Icone } from '../icones';
import type { Derived } from '../loja';
import { Abre, avisar, Botao, nb, Regua, Selo } from '../pecas';
import { Topo } from '../Topo';

export const dizer = (r: string, ok: string): void => {
  if (r === 'ok') return;
  if (r === 'copiado') avisar(ok);
  if (r === 'falhou') avisar('Não deu certo por aqui. Tente copiar o texto.');
};

function limites(m: Metric): string[] {
  const r = m.ruler!;
  const casas = (v: number) => (Number.isInteger(v) ? 0 : v < 2 ? 2 : 1);
  return r.bands.map((b, i) => {
    const de = i ? r.bands[i - 1].upTo : undefined;
    if (de === undefined) return `${b.label}: até ${num(b.upTo, casas(b.upTo))}`;
    return b.upTo === Infinity ? `${b.label}: a partir de ${num(de, casas(de))}` : `${b.label}: de ${num(de, casas(de))} a ${num(b.upTo, casas(b.upTo))}`;
  });
}

const comUnidade = (m: Metric) => `${m.text}${m.unit === '%' ? '%' : m.unit ? ` ${m.unit}` : ''}`;

export function LinhaMedida({ m, onGrafico }: { m: Metric; onGrafico?: () => void }) {
  const d = m.sincePrevious;
  return (
    <details className="medida">
      <summary>
        <span className="medida-nome">{m.label}</span>
        <span className="medida-valor">{m.text}{m.unit && <small>{m.unit === '%' ? '%' : ` ${m.unit}`}</small>}</span>
        {m.band && <Selo tom={m.band.tone}>{m.band.label}</Selo>}
        {!m.band && <span className="suave medida-sub">{m.sub}</span>}
        {d && <span className="suave medida-delta">{sinceText(d)}</span>}
        {m.ruler && m.at !== undefined && <Regua regua={m.ruler} em={m.at} rotulo={`${m.label}: ${comUnidade(m)}, ${m.band!.label}`} />}
      </summary>
      <div className="medida-mais pilha">
        {m.band && m.sub && <p><strong>{m.sub}</strong></p>}
        <p>{nb(m.what)}</p>
        <p>{nb(m.how)}</p>
        {m.sinceFirst && <p className="suave">{sinceText(m.sinceFirst, 'o início')}.</p>}
        {m.ruler && (
          <>
            <ul className="faixas-lista">{limites(m).map((t, i) => <li key={t} className={`tom-${m.ruler!.bands[i].tone}`}>{t}</li>)}</ul>
            <p className="ajuda">Referência: {m.ruler.source}.</p>
          </>
        )}
        {onGrafico && <Botao tipo="texto" onClick={onGrafico}>Ver no gráfico</Botao>}
      </div>
    </details>
  );
}

/** O peso dividido em gordura, músculo e o resto. */
function Partes({ o }: { o: Overview }) {
  const c = o.body;
  if (c.muscleKg === undefined) return null;
  const partes = [
    { nome: 'Gordura', kg: c.fatKg, cor: 'gordura' },
    { nome: 'Músculo', kg: c.muscleKg, cor: 'musculo' },
    { nome: 'Órgãos, ossos e pele', kg: c.weightKg - c.fatKg - c.muscleKg, cor: 'resto' },
  ];
  const texto = partes.map((p) => `${p.nome} ${num(p.kg)} kg`).join(', ');
  return (
    <figure className="partes">
      <div role="img" aria-label={`Seu peso: ${texto}`}>
        {partes.map((p) => <i key={p.nome} className={p.cor} style={{ flexGrow: p.kg }}>{p.kg / c.weightKg > 0.13 && `${num((p.kg / c.weightKg) * 100)}%`}</i>)}
      </div>
      <figcaption>
        {partes.map((p) => <span key={p.nome}><b className={p.cor} />{p.nome} <strong>{num(p.kg)} kg</strong></span>)}
      </figcaption>
    </figure>
  );
}

export function Corpo({ d }: { d: Derived }) {
  const a = useAcoes();
  const { overview: o, menu, training } = d;
  const [gerando, setGerando] = useState(false);
  const quando = new Date(o.latest.at);
  const oculto = o.block === 'transtorno';
  const medidas = o.limited ? o.metrics.filter((m) => m.key === 'peso') : o.metrics;
  const [, limite] = fatLimits(o.profile.sex, o.age);

  const pdf = async () => {
    setGerando(true);
    try {
      const { buildPdf } = await import('../../core/io/pdf');
      const r = await saveFile(`prumo-${dayKey(new Date())}.pdf`, buildPdf({ overview: o, menu, training, now: new Date() }), 'application/pdf');
      if (r === 'falhou') avisar('Não consegui salvar o PDF aqui.');
    } catch {
      avisar('Não consegui montar o PDF.');
    }
    setGerando(false);
  };

  return (
    <>
      <Topo titulo="Corpo" sub={oculto ? undefined : `Pesagem de ${fullDate(quando)}, ${clock(quando)}`} />
      <main className="miolo">
        <section className="pilha">
          <h2 className="manchete">{o.headline}</h2>
          {o.summary.map((t) => <p key={t}>{nb(t)}</p>)}
          {!o.limited && <Partes o={o} />}
        </section>

        {o.alerts.length > 0 && (
          <section>
            <h2>Atenção</h2>
            <div className="pilha">
              {o.alerts.map((x) => (
                <div key={x.title} className="aviso-caixa tom-atencao">
                  <Icone nome="alerta" />
                  <p><strong>{x.title}.</strong> {nb(x.text)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2>O que fazer primeiro</h2>
          <div className="prioridades">
            {o.priorities.map((p, i) => (
              <Abre key={p.id} titulo={p.title} aberto={i === 0}>
                <div className="pilha">
                  <p>{nb(p.why)}</p>
                  <ul className="pontos">{p.how.map((h) => <li key={h}>{nb(h)}</li>)}</ul>
                  <p className="esperar">{nb(p.goal)}</p>
                </div>
              </Abre>
            ))}
          </div>
        </section>

        {!o.limited && (
          <section>
            <h2>Nota do corpo</h2>
            <div className="nota-corpo">
              <p className="visor"><b>{o.score.total}</b> de 100</p>
              <p className="suave">{scoreLabel(o.score.total)}</p>
            </div>
            <ul className="partes-nota">
              {o.score.parts.map((p) => (
                <li key={p.label}>
                  <span>{p.label}</span>
                  <span className="suave">{Math.round(p.points)} de {Math.round(p.max)}</span>
                  <div className="barra" role="img" aria-label={`${p.label}: ${Math.round(p.points)} de ${Math.round(p.max)} pontos`}><i style={{ width: `${(p.points / p.max) * 100}%` }} /></div>
                  <small className="suave">{p.why}</small>
                </li>
              ))}
            </ul>
            {!o.tapeCheck && <Botao tipo="texto" onClick={a.fita}>Medir a cintura deixa a nota mais certa</Botao>}
          </section>
        )}

        {!oculto && (
          <section>
            <h2>{o.limited ? 'Registro' : 'Medida por medida'}</h2>
            {!o.limited && <p className="ajuda">Toque em uma linha para saber o que ela significa.</p>}
            <div className="lista-medidas">{medidas.map((m) => <LinhaMedida key={m.key} m={m} onGrafico={() => a.verGrafico(m.key)} />)}</div>
          </section>
        )}

        {o.change && !o.limited && (
          <section>
            <h2>O que mudou em {o.change.days} dias</h2>
            <p>{nb(o.change.text)}</p>
          </section>
        )}

        {o.strengths.length > 0 && (
          <section>
            <h2>O que já está bom</h2>
            <ul className="feitos">{o.strengths.map((t) => <li key={t}><Icone nome="feito" tamanho={20} />{nb(t)}</li>)}</ul>
          </section>
        )}

        {!o.limited && (
          <section>
            <h2>Seu alvo</h2>
            <dl className="ficha">
              {o.goal !== 'manter' && <div><dt>Peso</dt><dd>{num(o.targets.goalKg)} kg{o.projection.weeks ? `, em cerca de ${duration(o.projection.weeks)}` : ''}</dd></div>}
              <div><dt>Gordura</dt><dd>perto de {num(o.targets.fatPct, 0)}%, sempre abaixo de {limite}%</dd></div>
              <div><dt>Peso saudável para a sua altura</dt><dd>{num(o.targets.healthyKg[0], 0)} a {num(o.targets.healthyKg[1], 0)} kg</dd></div>
              <div><dt>Gasto por dia</dt><dd>cerca de {num(o.energy.tdee, 0)} kcal</dd></div>
              {o.diet && <div><dt>Plano por dia</dt><dd>{num(o.energy.kcal, 0)} kcal, com {o.energy.proteinG} g de proteína</dd></div>}
            </dl>
          </section>
        )}

        <section>
          <h2>Levar com você</h2>
          <div className="pilha">
            <Botao largo icone="conversa" onClick={a.conversar}>Analisar com o Claude</Botao>
            <Botao largo tipo="linha" icone="baixar" disabled={gerando} onClick={() => void pdf()}>{gerando ? 'Montando o PDF…' : 'Salvar em PDF'}</Botao>
            <Botao largo tipo="linha" icone="enviar" onClick={() => void shareText('Relatório do Prumo', reportText(o)).then((r) => dizer(r, 'Relatório copiado'))}>Enviar como texto</Botao>
          </div>
          {!o.limited && <p className="ajuda margem">{nb(marginText(o))}</p>}
          <p className="ajuda margem">O Prumo não faz diagnóstico e não substitui consulta com medicina ou nutrição.</p>
        </section>
      </main>
    </>
  );
}

/** Resultado logo depois da pesagem. */
export function Resumo({ o, onRelatorio, onRefazer, onClose }: { o: Overview; onRelatorio: () => void; onRefazer: () => void; onClose: () => void }) {
  const oculto = o.block === 'transtorno';
  const mostrar = ['gordura', 'musculo', 'magra', 'visceral', 'agua', 'idade'];
  const lista = o.limited || o.body.method === 'estimativa' ? [] : o.metrics.filter((m) => mostrar.includes(m.key));
  return (
    <>
      <div className="amarela resumo-peso">
        <div className="miolo">
          {oculto ? <p className="heroi-frase">Registro guardado.</p> : <p className="visor"><b>{num(o.latest.weightKg)}</b> kg</p>}
          <p>{nb(o.note)}</p>
        </div>
      </div>
      <div className="miolo resumo-corpo">
        {lista.length > 0 ? (
          <dl className="resumo-grade">
            {lista.map((m) => (
              <div key={m.key}>
                <dt>{m.label}</dt>
                <dd>{m.text}<small>{m.unit === '%' ? '%' : m.unit ? ` ${m.unit}` : ''}</small></dd>
                <dd className="suave">{m.sincePrevious ? sinceText(m.sincePrevious) : m.band?.label ?? 'primeira medida'}</dd>
              </div>
            ))}
          </dl>
        ) : !o.limited && (
          <div className="caixa pilha">
            <h3>Só o peso foi medido</h3>
            <p>A balança não conseguiu ler gordura e músculo. Costuma ser meia, pé molhado ou ressecado, ou sair antes do fim.</p>
            <Botao tipo="linha" onClick={onRefazer}>Pesar de novo</Botao>
          </div>
        )}
        <div className="acoes colunas">
          <Botao onClick={onRelatorio}>Ver o relatório</Botao>
          <Botao tipo="linha" onClick={onClose}>Fechar</Botao>
        </div>
      </div>
    </>
  );
}
