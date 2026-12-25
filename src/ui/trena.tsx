/** A trena: o peso como posição numa fita métrica. */
import { useEffect, useRef, useState } from 'react';
import { num } from '../core/util';

export function useLargura<T extends Element>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.round(el.getBoundingClientRect().width));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export const semMovimento = (): boolean => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Acompanha um número com suavidade. */
export function useSuave(alvo: number, ms = 110): number {
  const [v, setV] = useState(alvo);
  const atual = useRef(alvo);
  useEffect(() => {
    if (semMovimento()) {
      atual.current = alvo;
      setV(alvo);
      return;
    }
    let id = 0;
    let antes = performance.now();
    const passo = (agora: number) => {
      const k = 1 - Math.exp(-(agora - antes) / ms);
      antes = agora;
      const falta = alvo - atual.current;
      atual.current = Math.abs(falta) < 0.004 ? alvo : atual.current + falta * k;
      setV(atual.current);
      if (atual.current !== alvo) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, ms]);
  return v;
}

/** Marcas de `lo` a `hi`: curtas, médias e longas, num caminho só. */
function marcas(lo: number, hi: number, passo: number, x: (kg: number) => number, base: number): { d: string; numeros: number[] } {
  let d = '';
  const numeros: number[] = [];
  for (let i = Math.ceil(lo / passo - 1e-6); i * passo <= hi + 1e-6; i++) {
    const longa = i % 10 === 0;
    const alto = longa ? 22 : i % 5 === 0 ? 15 : 9;
    d += `M${x(i * passo).toFixed(1)} ${base}v${-alto}`;
    if (longa) numeros.push(i * passo);
  }
  return { d, numeros };
}

/** Fita parada, com início, agora e meta. */
export function TrenaMeta({ agora, inicio, meta }: { agora: number; inicio?: number; meta?: number }) {
  const [ref, w] = useLargura<SVGSVGElement>();
  const H = 104;
  const pontos = [agora, inicio, meta].filter((v): v is number => v !== undefined);
  let lo = Math.min(...pontos);
  let hi = Math.max(...pontos);
  const folga = Math.max(0.7, (hi - lo) * 0.13);
  lo -= folga;
  hi += folga;
  if (hi - lo < 4) {
    const c = (hi + lo) / 2;
    lo = c - 2;
    hi = c + 2;
  }
  const x = (kg: number) => ((kg - lo) / (hi - lo)) * w;
  const porKg = w / (hi - lo);
  const passo = [0.1, 0.2, 0.5, 1, 2, 5, 10].find((s) => s * porKg >= 5.5) ?? 10;
  const { d, numeros } = marcas(lo, hi, passo, x, H - 7);
  const bandeira = (kg: number, nome: string) => {
    // O texto fica para o lado de dentro da fita.
    const fim = x(kg) > w / 2;
    return (
      <g key={nome}>
        <path d={`M${x(kg)} 4V${H - 7}`} className="trena-linha" />
        <text x={x(kg) + (fim ? -6 : 6)} y={15} textAnchor={fim ? 'end' : 'start'} className="trena-nome">{nome} <tspan>{num(kg)}</tspan></text>
      </g>
    );
  };
  const longe = (a?: number) => a !== undefined && Math.abs(a - agora) >= 0.3;
  const descricao = [`Peso atual ${num(agora)} kg`, longe(inicio) && `início ${num(inicio!)} kg`, longe(meta) && `meta ${num(meta!)} kg`].filter(Boolean).join(', ');
  return (
    <svg ref={ref} className="trena" height={H} role="img" aria-label={descricao}>
      {w > 0 && (
        <>
          {longe(meta) && <rect x={Math.min(x(agora), x(meta!))} width={Math.abs(x(meta!) - x(agora))} y={H - 7} height={7} className="trena-falta" />}
          {longe(inicio) && <rect x={Math.min(x(agora), x(inicio!))} width={Math.abs(x(inicio!) - x(agora))} y={H - 7} height={7} className="trena-feito" />}
          <path d={d} className="trena-marcas" />
          {numeros.map((n) => (x(n) > 14 && x(n) < w - 14 && pontos.every((v) => Math.abs(x(n) - x(v)) > 17) ? <text key={n} x={x(n)} y={H - 36} textAnchor="middle" className="trena-numero">{num(n, 0)}</text> : null))}
          {longe(meta) && bandeira(meta!, 'Meta')}
          {longe(inicio) && bandeira(inicio!, 'Início')}
          <path d={`M${x(agora)} 30V${H}`} className="trena-ponteiro" />
          <path d={`M${x(agora) - 8} 24h16l-8 12z`} className="trena-seta" />
        </>
      )}
    </svg>
  );
}

/** Fita que corre sob um ponteiro fixo, para a pesagem ao vivo. */
export function TrenaViva({ kg }: { kg: number }) {
  const [ref, w] = useLargura<SVGSVGElement>();
  const v = useSuave(kg);
  const H = 132;
  const porKg = 96;
  const meio = w / 2;
  const x = (n: number) => meio + (n - v) * porKg;
  const lo = Math.max(0, v - meio / porKg - 0.2);
  const { d, numeros } = marcas(lo, v + meio / porKg + 0.2, 0.1, x, H);
  return (
    <svg ref={ref} className="trena viva" height={H} aria-hidden="true">
      {w > 0 && (
        <>
          <path d={d} className="trena-marcas" />
          {numeros.filter((n) => Math.abs(x(n) - meio) > 13).map((n) => <text key={n} x={x(n)} y={H - 34} textAnchor="middle" className="trena-numero">{num(n, 0)}</text>)}
          <path d={`M${meio} 14V${H}`} className="trena-ponteiro" />
          <path d={`M${meio - 11} 0h22l-11 17z`} className="trena-seta" />
        </>
      )}
    </svg>
  );
}
