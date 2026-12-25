/** Peças reutilizadas em todas as telas. */
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { Ruler, Tone } from '../core/body/faixas';
import { clamp, num } from '../core/util';
import { Icone, type IconName } from './icones';

type BotaoProps = {
  children: ReactNode;
  onClick?: () => void;
  tipo?: 'cheio' | 'linha' | 'texto' | 'perigo';
  icone?: IconName;
  disabled?: boolean;
  largo?: boolean;
  submit?: boolean;
};
export function Botao({ children, onClick, tipo = 'cheio', icone, disabled, largo, submit }: BotaoProps) {
  return (
    <button type={submit ? 'submit' : 'button'} className={`botao ${tipo}${largo ? ' largo' : ''}`} onClick={onClick} disabled={disabled}>
      {icone && <Icone nome={icone} tamanho={20} />}
      <span>{children}</span>
    </button>
  );
}

export function BotaoIcone({ nome, rotulo, onClick }: { nome: IconName; rotulo: string; onClick: () => void }) {
  return (
    <button type="button" className="botao-icone" aria-label={rotulo} onClick={onClick}>
      <Icone nome={nome} />
    </button>
  );
}

/** Abre por cima da tela. O foco vai para a própria folha: no botão de fechar, o iPhone desenharia um contorno. */
export function abreDialogo(d: HTMLDialogElement): void {
  if (!d.open) d.showModal();
  d.focus({ preventScroll: true });
}

/** Folha que sobe por cima da tela. `cheia` ocupa tudo. */
export function Folha({ titulo, onClose, children, cheia, rodape }: { titulo: string; onClose: () => void; children: ReactNode; cheia?: boolean; rodape?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    abreDialogo(d);
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={cheia ? 'folha cheia' : 'folha'}
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="folha-caixa">
        <header className="folha-topo">
          <h2 id={id}>{titulo}</h2>
          <BotaoIcone nome="fechar" rotulo="Fechar" onClick={onClose} />
        </header>
        <div className="folha-corpo">{children}</div>
        {rodape && <footer className="folha-rodape">{rodape}</footer>}
      </div>
    </dialog>
  );
}

export interface Opcao<T> {
  v: T;
  t: string;
  /** Explicação curta. */
  d?: string;
  selo?: string;
}

/** Mantém o número e a unidade na mesma linha. */
export const nb = (t: string): string => t.replace(/(\d) (kg|g|kcal|cm|ml|s|anos|litros|minutos|semanas|meses|dias)(?![\wÀ-ú])/g, '$1\u00a0$2');

type EscolhaProps<T> = { rotulo: string; ajuda?: string; opcoes: Opcao<T>[]; valor: T | undefined; onChange: (v: T) => void; fichas?: boolean };
/** Uma opção entre várias. */
export function Escolha<T extends string | number>({ rotulo, ajuda, opcoes, valor, onChange, fichas }: EscolhaProps<T>) {
  const nome = useId();
  return (
    <fieldset className="campo">
      <legend>{rotulo}</legend>
      {ajuda && <p className="ajuda">{ajuda}</p>}
      <div className={!fichas ? 'opcoes' : opcoes.length > 5 && opcoes.every((o) => o.t.length === 1) ? 'fichas numeros' : 'fichas'}>
        {opcoes.map((o) => (
          <label key={o.v} className="opcao">
            <input type="radio" name={nome} checked={valor === o.v} onChange={() => onChange(o.v)} />
            <span className="opcao-texto">
              <strong>{o.t}{o.selo && <em>{o.selo}</em>}</strong>
              {o.d && <small>{o.d}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type VariasProps<T> = { rotulo: string; ajuda?: string; opcoes: Opcao<T>[]; valor: T[]; onChange: (v: T[]) => void; fichas?: boolean };
/** Várias opções ao mesmo tempo. */
export function Varias<T extends string>({ rotulo, ajuda, opcoes, valor, onChange, fichas }: VariasProps<T>) {
  return (
    <fieldset className="campo">
      <legend>{rotulo}</legend>
      {ajuda && <p className="ajuda">{ajuda}</p>}
      <div className={fichas ? 'fichas' : 'opcoes'}>
        {opcoes.map((o) => (
          <label key={o.v} className="opcao">
            <input type="checkbox" checked={valor.includes(o.v)} onChange={(e) => onChange(e.target.checked ? [...valor, o.v] : valor.filter((x) => x !== o.v))} />
            <span className="opcao-texto">
              <strong>{o.t}</strong>
              {o.d && <small>{o.d}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type CampoProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  rotulo: string; valor: string; onChange: (v: string) => void; unidade?: string; ajuda?: string; erro?: string;
};
export function Campo({ rotulo, valor, onChange, unidade, ajuda, erro, ...resto }: CampoProps) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada">
        <input id={id} value={valor} onChange={(e) => onChange(e.target.value)} autoComplete="off" aria-invalid={!!erro} aria-describedby={erro || ajuda ? `${id}-a` : undefined} {...resto} />
        {resto.type === 'date' && !valor && <span className="data-vazia" aria-hidden="true">Toque para escolher</span>}
        {unidade && <span>{unidade}</span>}
      </div>
      {(erro || ajuda) && <p id={`${id}-a`} className={erro ? 'erro' : 'ajuda'}>{erro ?? ajuda}</p>}
    </div>
  );
}

export function Interruptor({ rotulo, detalhe, ligado, onChange }: { rotulo: string; detalhe?: string; ligado: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="interruptor">
      <span><strong>{rotulo}</strong>{detalhe && <small>{detalhe}</small>}</span>
      <input type="checkbox" role="switch" checked={ligado} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** Bolinha de feito, para refeições, treinos e compras. */
export function Check({ feito, rotulo, onChange }: { feito: boolean; rotulo: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={feito} aria-label={rotulo} onClick={() => onChange(!feito)}>
      <span><Icone nome="feito" tamanho={18} /></span>
    </button>
  );
}

export const Selo = ({ tom, children }: { tom: Tone; children: ReactNode }) => <span className={`selo tom-${tom}`}>{children}</span>;

/** Faixas de referência com um ponteiro no valor da pessoa. */
export function Regua({ regua: r, em, rotulo }: { regua: Ruler; em: number; rotulo: string }) {
  const pos = (v: number) => (clamp((v - r.min) / (r.max - r.min), 0, 1) * 100);
  let from = r.min;
  const bands = r.bands.map((b) => {
    const x = { ...b, de: from, ate: Math.min(b.upTo, r.max) };
    from = x.ate;
    return x;
  }).filter((b) => b.ate > b.de);
  const digits = (v: number) => (Number.isInteger(v) ? 0 : v < 2 ? 2 : 1);
  return (
    <div className="regua" role="img" aria-label={rotulo}>
      <div className="regua-faixas">
        {bands.map((b) => <i key={b.label} className={`tom-${b.tone}`} style={{ left: `${pos(b.de)}%`, width: `calc(${pos(b.ate) - pos(b.de)}% - 2px)` }} />)}
        <b style={{ left: `${pos(em)}%` }} />
      </div>
      <div className="regua-limites">
        {bands.slice(0, -1).map((b) => <span key={b.label} style={{ left: `${pos(b.ate)}%` }}>{num(b.ate, digits(b.ate))}</span>)}
      </div>
    </div>
  );
}

export const Marcas = () => <div className="marcas" aria-hidden="true" />;

export function Barra({ valor, total, rotulo, tom }: { valor: number; total: number; rotulo: string; tom?: Tone }) {
  return (
    <div className={`barra${tom ? ` tom-${tom}` : ''}`} role="img" aria-label={rotulo}>
      <i style={{ width: `${clamp(total ? valor / total : 0, 0, 1) * 100}%` }} />
    </div>
  );
}

/** Texto que abre e fecha. */
export function Abre({ titulo, children, aberto }: { titulo: ReactNode; children: ReactNode; aberto?: boolean }) {
  return (
    <details className="abre" open={aberto}>
      <summary><span>{titulo}</span><Icone nome="abrir" tamanho={20} /></summary>
      <div className="abre-corpo">{children}</div>
    </details>
  );
}

// ---- Avisos rápidos --------------------------------------------------------------------------

let push: (t: string) => void = () => undefined;
export const avisar = (t: string): void => push(t);

export function Avisos() {
  const [texto, setTexto] = useState<{ t: string; n: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let n = 0;
    push = (t) => setTexto({ t, n: ++n });
    return () => { push = () => undefined; };
  }, []);
  useEffect(() => {
    if (!texto) return;
    // Como popover, o aviso aparece por cima das folhas abertas.
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    try { el?.hidePopover?.(); } catch { /* já estava fechado */ }
    try { el?.showPopover?.(); } catch { /* navegador antigo: fica como caixa comum */ }
    const timer = setTimeout(() => setTexto(null), 3200);
    return () => clearTimeout(timer);
  }, [texto]);
  return <div className="avisos" role="status">{texto && <div ref={ref} className="aviso" popover="manual">{texto.t}</div>}</div>;
}
