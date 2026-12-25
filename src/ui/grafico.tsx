/** Linha do tempo de uma medida: pontos do dia, tendência e meta. */
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clamp, DAY, fullDate, num, shortDate } from '../core/util';
import { Abre } from './pecas';
import { useLargura } from './trena';

export interface Ponto {
  at: number;
  v: number;
  /** Valor suavizado; quando existe, vira a linha principal. */
  linha?: number;
}

interface Props {
  nome: string;
  pontos: Ponto[];
  unidade: string;
  digitos: number;
  meta?: { v: number; nome: string };
}

const H = 232;
const TOPO = 26;
const BASE = 26;
const DIR = 14;
const ESQ = 34;

function escala(lo: number, hi: number): number[] {
  const bruto = (hi - lo) / 4;
  const p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= bruto) ?? bruto;
  const out: number[] = [];
  for (let i = Math.ceil(lo / passo - 1e-9); i * passo <= hi + 1e-9; i++) out.push(Number((i * passo).toFixed(6)));
  return out;
}

export function GraficoTempo({ nome, pontos, unidade, digitos, meta }: Props) {
  const [ref, w] = useLargura<HTMLDivElement>();
  const [foco, setFoco] = useState<number | null>(null);
  const com = unidade ? (unidade === '%' ? '%' : ` ${unidade}`) : '';
  const valor = (v: number) => `${num(v, digitos)}${com}`;
  const temLinha = pontos.some((p) => p.linha !== undefined);

  const todos = pontos.flatMap((p) => [p.v, p.linha ?? p.v]);
  let lo = Math.min(...todos);
  let hi = Math.max(...todos);
  const minimo = digitos === 0 ? 4 : 1.6;
  if (hi - lo < minimo) {
    const c = (hi + lo) / 2;
    lo = c - minimo / 2;
    hi = c + minimo / 2;
  }
  // Meta muito distante achataria a linha: nesse caso ela vira uma frase embaixo.
  const metaCabe = meta && Math.max(hi, meta.v) - Math.min(lo, meta.v) <= (hi - lo) * 3.2;
  if (meta && metaCabe) {
    lo = Math.min(lo, meta.v);
    hi = Math.max(hi, meta.v);
  }
  const folga = (hi - lo) * 0.08;
  lo -= folga;
  hi += folga;
  const t0 = pontos[0].at;
  const t1 = pontos[pontos.length - 1].at;
  const x = (at: number) => (t1 === t0 ? (ESQ + w - DIR) / 2 : ESQ + 6 + ((at - t0) / (t1 - t0)) * (w - ESQ - DIR - 6));
  const y = (v: number) => TOPO + ((hi - v) / (hi - lo)) * (H - TOPO - BASE);
  const de = (p: Ponto) => p.linha ?? p.v;
  const caminho = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)} ${y(de(p)).toFixed(1)}`).join('');
  const fim = pontos[pontos.length - 1];
  const riscos = escala(lo, hi);

  const datas: number[] = [];
  if (w > 0) {
    const n = Math.min(4, Math.max(2, Math.floor((w - ESQ) / 90)), Math.max(1, Math.round((t1 - t0) / DAY) + 1));
    for (let i = 0; i < n; i++) datas.push(n === 1 ? t0 : t0 + ((t1 - t0) * i) / (n - 1));
  }

  const perto = (e: PointerEvent<HTMLDivElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    pontos.forEach((p, i) => { if (Math.abs(x(p.at) - px) < Math.abs(x(pontos[best].at) - px)) best = i; });
    setFoco(best);
  };
  const teclas = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    setFoco((f) => clamp((f ?? pontos.length - 1) + d, 0, pontos.length - 1));
  };
  const f = foco !== null ? pontos[Math.min(foco, pontos.length - 1)] : null;
  // O rótulo do fim fica logo acima ou logo abaixo de tudo o que há no trecho que ele ocupa.
  const rotulo = `${temLinha && pontos.length > 1 ? 'tendência ' : ''}${valor(de(fim))}`;
  const largura = rotulo.length * 7.2;
  const rotuloFim = clamp(x(fim.at), 40, w - 4);
  const aEsquerda = rotuloFim + largura / 2 > w - 4;
  const inicioRotulo = aEsquerda ? rotuloFim - largura : rotuloFim - largura / 2;
  const noTrecho = pontos.filter((p) => x(p.at) >= inicioRotulo - 6);
  const alturas = noTrecho.flatMap((p) => [y(p.v), y(de(p))]);
  // Com poucas pesagens, a linha cruza o começo do rótulo entre dois pontos.
  const antes = pontos[pontos.length - noTrecho.length - 1];
  if (antes) {
    const depois = noTrecho[0];
    const parte = (inicioRotulo - 6 - x(antes.at)) / (x(depois.at) - x(antes.at));
    alturas.push(y(de(antes)) + parte * (y(de(depois)) - y(de(antes))));
  }
  const acima = Math.min(...alturas) - 11;
  const abaixo = Math.max(...alturas) + 21;
  const naMeta = (b: number) => !!meta && !!metaCabe && y(meta.v) > b - 17 && y(meta.v) < b + 7;
  const cabe = (b: number) => b >= 13 && b <= H - BASE - 5 && !naMeta(b);
  const ordem = y(de(fim)) - acima <= abaixo - y(de(fim)) ? [acima, abaixo] : [abaixo, acima];
  const rotuloY = ordem.find(cabe) ?? clamp(ordem[0], 13, H - BASE - 5);

  return (
    <div className="grafico">
      <div
        ref={ref} className="grafico-area" tabIndex={0} role="img"
        aria-label={`${nome}: de ${valor(de(pontos[0]))} em ${shortDate(new Date(t0))} para ${valor(de(fim))} em ${shortDate(new Date(t1))}${meta ? `. ${meta.nome}: ${valor(meta.v)}` : ''}`}
        onPointerDown={perto} onPointerMove={perto} onPointerLeave={() => setFoco(null)} onBlur={() => setFoco(null)} onKeyDown={teclas}
      >
        {w > 0 && (
          <svg width={w} height={H} aria-hidden="true">
            {riscos.map((v) => (
              <g key={v}>
                <path d={`M${ESQ} ${y(v)}H${w}`} className="g-risco" />
                <text x={ESQ - 6} y={y(v) + 4} textAnchor="end" className="g-eixo">{num(v, riscos.some((r) => !Number.isInteger(r)) ? 1 : 0)}</text>
              </g>
            ))}
            {datas.map((at, i) => (
              <text key={at} x={x(at)} y={H - 6} textAnchor={datas.length === 1 ? 'middle' : i === 0 ? 'start' : i === datas.length - 1 ? 'end' : 'middle'} className="g-eixo">{shortDate(new Date(at))}</text>
            ))}
            {pontos.length > 1 && <path d={`${caminho}L${x(t1)} ${H - BASE}L${x(t0)} ${H - BASE}Z`} className="g-area" />}
            {meta && metaCabe && (
              <>
                <path d={`M${ESQ} ${y(meta.v)}H${w}`} className="g-meta" />
                <text x={ESQ + 6} y={y(meta.v) - 6} className="g-meta-nome">{meta.nome} {valor(meta.v)}</text>
              </>
            )}
            {temLinha && pontos.map((p) => <circle key={p.at} cx={x(p.at)} cy={y(p.v)} r={2.4} className="g-dia" />)}
            {pontos.length > 1 && <path d={caminho} className="g-linha" />}
            {!temLinha && pontos.length <= 24 && pontos.map((p) => <circle key={p.at} cx={x(p.at)} cy={y(p.v)} r={4} className="g-ponto" />)}
            {!f && (
              <>
                <circle cx={x(fim.at)} cy={y(de(fim))} r={5} className="g-ponto" />
                <text x={rotuloFim} y={rotuloY} textAnchor={aEsquerda ? 'end' : 'middle'} className="g-valor">{temLinha && pontos.length > 1 && <tspan className="g-valor-nome">tendência </tspan>}{valor(de(fim))}</text>
              </>
            )}
            {f && (
              <>
                <path d={`M${x(f.at)} ${TOPO - 8}V${H - BASE}`} className="g-mira" />
                <circle cx={x(f.at)} cy={y(de(f))} r={5} className="g-ponto" />
              </>
            )}
          </svg>
        )}
        {f && (
          <div className={y(de(f)) < H / 2 ? 'g-dica' : 'g-dica acima'} style={{ left: clamp(x(f.at), 74, w - 74), top: y(de(f)) }}>
            <strong>{valor(f.v)}</strong>
            {f.linha !== undefined && <span>tendência {valor(f.linha)}</span>}
            <span>{fullDate(new Date(f.at))}</span>
          </div>
        )}
      </div>
      {meta && !metaCabe && <p className="ajuda">{meta.nome}: {valor(meta.v)}, fora da área deste gráfico.</p>}
      <Abre titulo="Ver em tabela">
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Data</th><th>{nome}</th>{temLinha && <th>Tendência</th>}</tr></thead>
            <tbody>
              {[...pontos].reverse().map((p) => (
                <tr key={p.at}><td>{fullDate(new Date(p.at))}</td><td>{valor(p.v)}</td>{temLinha && <td>{p.linha === undefined ? '' : valor(p.linha)}</td>}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </Abre>
    </div>
  );
}
