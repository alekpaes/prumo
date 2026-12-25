/** Pesagem ao vivo: procura a balança, acompanha o peso e guarda o resultado. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Problem, Source } from '../../ble/fonte';
import { ScaleLink, type LinkState } from '../../ble/ligacao';
import { isIphone } from '../../ble/navegador';
import type { LearnedFormat } from '../../core/scale/aprender';
import type { WeighResult } from '../../core/scale/sessao';
import type { Measurement, PairedScale } from '../../core/types';
import { num, shortDate, uid } from '../../core/util';
import { env } from '../../plataforma/ambiente';
import { buzz } from '../../plataforma/aparelho';
import { copyText } from '../../plataforma/sair';
import { abreDialogo, avisar, Botao, BotaoIcone } from '../pecas';
import { TrenaViva, useSuave } from '../trena';

export interface PesagemProps {
  source: Source;
  pessoa: { male: boolean; age: number; heightCm: number };
  anterior?: Measurement;
  balanca: PairedScale | null;
  aprendidos: LearnedFormat[];
  /** Esconde os números do corpo. */
  semNumeros?: boolean;
  onPesou: (m: Measurement, balanca: PairedScale) => void;
  /** Mostrado depois de guardar. Sem ele, a pesagem fecha sozinha. */
  resumo?: (refazer: () => void) => ReactNode;
  onDigitar: () => void;
  onEnsinar?: () => void;
  onClose: () => void;
}

const PROBLEMA: Record<Problem, { titulo: string; texto: string; passos?: string[] }> = {
  desligado: { titulo: 'O Bluetooth está desligado', texto: 'Ligue o Bluetooth na Central de Controle do iPhone e tente de novo.' },
  sem_permissao: env === 'app'
    ? { titulo: 'Falta liberar o Bluetooth', texto: 'Nos Ajustes do iPhone, entre em Prumo e ligue o Bluetooth.' }
    : { titulo: 'O navegador não liberou o Bluetooth', texto: 'Nos Ajustes do iPhone, entre em Bluefy e ligue o Bluetooth.' },
  sem_suporte: env === 'app'
    ? { titulo: 'O iPhone não entregou o Bluetooth', texto: 'Desligue e ligue o Bluetooth. Se continuar assim, reinicie o iPhone.' }
    : { titulo: 'Este navegador não usa Bluetooth', texto: 'No iPhone, abra este mesmo endereço no navegador Bluefy. No computador ou no Android, use o Chrome.' },
  anuncios_desligados: {
    titulo: 'Falta um ajuste no Bluefy', texto: 'Ele precisa ouvir os avisos que a balança transmite.',
    passos: ['Abra os ajustes do Bluefy.', 'Ligue a opção Enable BLE Advertisements.', 'Feche o Bluefy por completo e abra de novo.'],
  },
  cancelado: { titulo: 'Nenhuma balança escolhida', texto: 'Suba na balança para ela ligar e tente outra vez.' },
  falhou: { titulo: 'Não deu para usar o Bluetooth', texto: 'Desligue e ligue o Bluetooth do aparelho e tente de novo.' },
};

/** Balança vista de cima, com o lugar dos pés. */
const DesenhoBalanca = () => (
  <svg viewBox="0 0 240 220" className="desenho-balanca" role="img" aria-label="Pés descalços sobre os quatro sensores de metal da balança">
    <rect x="14" y="10" width="212" height="200" rx="26" fill="#fff" />
    <rect x="88" y="24" width="64" height="26" rx="6" fill="var(--fita-tinta)" />
    <text x="120" y="42.5" textAnchor="middle" fill="var(--fita)" fontFamily="var(--estreita)" fontWeight="700" fontSize="17">0,0</text>
    {[[60, 88], [180, 88], [60, 172], [180, 172]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="27" fill="#dfddd4" />)}
    {[0, 1].map((lado) => (
      <g key={lado} transform={lado ? 'translate(240 0) scale(-1 1)' : undefined} fill="var(--fita-tinta)">
        <path d="M44 100c0-14 9-20 20-20s19 8 18 22c-1 12-6 20-6 34 0 12 6 18 6 32 0 13-8 22-18 22s-18-9-18-22c0-14 5-20 4-34-1-13-6-20-6-34z" />
        <circle cx="74" cy="68" r="8" /><circle cx="60" cy="67" r="5.5" /><circle cx="50" cy="71" r="4.6" /><circle cx="42.5" cy="78" r="4" /><circle cx="38" cy="87" r="3.5" />
      </g>
    ))}
  </svg>
);

const dicas = [
  'A balança só transmite com alguém em cima. Suba e espere o visor acender.',
  'Deixe o celular a menos de 2 metros.',
  'Feche o app OKOK: algumas balanças falam com um app de cada vez.',
  'Troque as pilhas se o visor estiver fraco.',
];

export function Pesagem(p: PesagemProps) {
  const { source, anterior, semNumeros } = p;
  const [rodada, setRodada] = useState({ n: 0, livre: false, refazendo: false });
  const [st, setSt] = useState<LinkState>({ status: 'ligando', heard: 0, connecting: false, session: { phase: 'procurando', weightKg: 0 } });
  const [demora, setDemora] = useState(false);
  const [duvida, setDuvida] = useState<'balanca' | 'pessoa' | null>(null);
  const [guardado, setGuardado] = useState(false);
  const link = useRef<ScaleLink | null>(null);
  const caixa = useRef<HTMLDialogElement>(null);
  const par = rodada.livre ? null : p.balanca;

  useEffect(() => {
    const d = caixa.current!;
    abreDialogo(d);
    return () => d.close();
  }, []);

  useEffect(() => {
    const l = new ScaleLink(source, {
      pairedKey: par?.key, learned: p.aprendidos, person: p.pessoa,
      // Muitas balanças repetem o último resultado por alguns segundos.
      lastSaved: anterior && Date.now() - Date.parse(anterior.at) < 10 * 60_000 ? { weightKg: anterior.weightKg, impedance: anterior.impedance } : undefined,
    }, setSt);
    link.current = l;
    setSt(l.state);
    void l.start();
    return () => void l.stop();
    // Uma nova rodada recria a ligação; o resto não muda durante a pesagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rodada]);

  const { phase, weightKg, result } = st.session;

  useEffect(() => {
    if (phase !== 'procurando') return setDemora(false);
    const t = setTimeout(() => setDemora(true), 15_000);
    return () => clearTimeout(t);
  }, [phase, rodada]);

  const guardar = (r: WeighResult) => {
    void buzz('pronto');
    setDuvida(null);
    setGuardado(true);
    p.onPesou(
      { id: uid(), at: new Date(r.at).toISOString(), weightKg: Math.round(r.weightKg * 100) / 100, impedance: r.impedance, given: r.given, source: source.kind === 'simulado' ? 'exemplo' : 'balanca', protocol: r.protocol },
      { key: r.deviceKey, deviceId: r.deviceId, name: r.name, protocol: r.protocol },
    );
  };
  const estranho = (kg: number) => !!anterior && Math.abs(kg - anterior.weightKg) > Math.max(4, anterior.weightKg * 0.05);
  const conferir = (r: WeighResult) => (estranho(r.weightKg) ? setDuvida('pessoa') : guardar(r));

  useEffect(() => {
    if (phase === 'impedancia') void buzz('toque');
    if (phase !== 'pronto' || !result || guardado || duvida) return;
    if (!par && source.kind !== 'simulado') setDuvida('balanca');
    else conferir(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, result]);

  const recomecar = (o: { livre?: boolean; refazendo?: boolean } = {}) => {
    setGuardado(false);
    setDuvida(null);
    setRodada((r) => ({ n: r.n + 1, livre: o.livre ?? r.livre, refazendo: o.refazendo ?? false }));
  };

  const kg = useSuave(weightKg);
  const mostra = guardado && p.resumo;
  const problema = st.status === 'erro' && st.problem ? PROBLEMA[st.problem] : null;
  const safari = env !== 'app' && st.problem === 'sem_suporte' && isIphone();
  const frase = useMemo(() => {
    if (phase === 'pesando') return ['Medindo o peso', 'Fique sem se mexer e sem se apoiar.'];
    if (phase === 'impedancia') return ['Medindo gordura e músculo', 'Peso guardado. Continue na balança mais alguns segundos.'];
    return [rodada.refazendo ? 'Desça e suba de novo' : 'Suba na balança', 'Pés descalços e secos, encostando nos sensores de metal.'];
  }, [phase, rodada]);

  return (
    <dialog ref={caixa} tabIndex={-1} className="folha cheia pesagem" aria-label="Pesagem" onCancel={(e) => { e.preventDefault(); p.onClose(); }}>
      <div className="pesagem-topo miolo">
        <span className="nome">Pesagem</span>
        <BotaoIcone nome="fechar" rotulo="Fechar" onClick={p.onClose} />
      </div>
      {mostra ? (
        <div className="pesagem-resumo">{p.resumo!(() => recomecar({ refazendo: true }))}</div>
      ) : (
        <>
          <div className="pesagem-meio miolo" aria-live="polite">
            {problema ? (
              <div className="problema">
                <h2>{problema.titulo}</h2>
                <p>{problema.texto}</p>
                {problema.passos && <ol className="passos">{problema.passos.map((x) => <li key={x}>{x}</li>)}</ol>}
                <div className="acoes">
                  {safari ? (
                    <Botao icone="copiar" onClick={() => void copyText(location.href).then((ok) => avisar(ok ? 'Endereço copiado' : 'Copie o endereço na barra do navegador'))}>Copiar endereço</Botao>
                  ) : (
                    <Botao onClick={() => recomecar()}>Tentar de novo</Botao>
                  )}
                  {st.problem === 'sem_permissao' && env === 'app' && <Botao tipo="linha" onClick={() => void import('../../ble/nativo').then((m) => m.openIosSettings())}>Abrir Ajustes</Botao>}
                  {source.pick && st.problem === 'anuncios_desligados' && <Botao tipo="linha" onClick={() => void link.current?.pick()}>Escolher na lista</Botao>}
                  <Botao tipo="texto" onClick={p.onDigitar}>Digitar o peso</Botao>
                </div>
              </div>
            ) : duvida && result ? (
              <div className="problema">
                {!semNumeros && <p className="visor"><b>{num(result.weightKg)}</b> kg</p>}
                {duvida === 'balanca' ? (
                  <>
                    <h2>O número bate com o visor da balança?</h2>
                    <p>Só pergunto na primeira vez. Depois o Prumo reconhece a sua balança sozinho.</p>
                    <div className="acoes colunas">
                      <Botao onClick={() => conferir(result)}>Sim, é a minha</Botao>
                      <Botao tipo="linha" onClick={() => { link.current?.reject(result.deviceKey); setDuvida(null); }}>Não bate</Botao>
                    </div>
                  </>
                ) : (
                  <>
                    <h2>Este peso é seu?</h2>
                    <p>{semNumeros ? 'Ele está bem diferente do último registro.' : `Seu último registro foi ${num(anterior!.weightKg)} kg, em ${shortDate(new Date(anterior!.at))}.`}</p>
                    <div className="acoes colunas">
                      <Botao onClick={() => guardar(result)}>É meu</Botao>
                      <Botao tipo="linha" onClick={p.onClose}>Não guardar</Botao>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                {phase === 'procurando' ? !demora && <DesenhoBalanca /> : semNumeros ? null : <p className="visor vivo"><b>{num(kg)}</b> kg</p>}
                <h2>{frase[0]}</h2>
                <p>{frase[1]}</p>
                {phase === 'impedancia' && <div className="pulso" aria-hidden="true"><i /></div>}
                {phase === 'procurando' && (
                  <p className="ouvindo">
                    {st.connecting ? 'Conectando à balança…'
                      : st.status !== 'ouvindo' ? 'Ligando o Bluetooth…'
                      : st.heard ? 'Bluetooth ligado, procurando a balança.' : 'Bluetooth ligado, sem sinais por perto ainda.'}
                  </p>
                )}
                {phase === 'procurando' && st.other && (
                  <div className="outra">
                    <p>{semNumeros ? 'Outra balança está transmitindo.' : `Outra balança está transmitindo ${num(st.other.weightKg)} kg.`}</p>
                    <Botao tipo="linha" onClick={() => recomecar({ livre: true })}>É a minha, usar esta</Botao>
                  </div>
                )}
                {phase === 'procurando' && demora && !st.other && (
                  <div className="demora">
                    <ul className="pontos">{dicas.map((x) => <li key={x}>{x}</li>)}</ul>
                    <div className="acoes">
                      {source.pick && <Botao tipo="linha" onClick={() => void link.current?.pick()}>Escolher na lista</Botao>}
                      {p.onEnsinar && <Botao tipo="linha" onClick={p.onEnsinar}>Ensinar minha balança</Botao>}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          {!problema && !duvida && <div className="miolo pesagem-digitar"><Botao tipo="texto" onClick={p.onDigitar}>Digitar o peso</Botao></div>}
          <div className="pesagem-fita">{semNumeros ? null : <TrenaViva kg={problema ? 0 : weightKg} />}</div>
        </>
      )}
    </dialog>
  );
}
