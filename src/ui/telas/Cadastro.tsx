/** Primeiros passos: quem é, saúde, peso, objetivo, rotina e comida. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { pickSource } from '../../ble/escolher';
import type { Source } from '../../ble/fonte';
import { demoState } from '../../core/exemplo';
import { readBackup } from '../../core/io/arquivos';
import type { Measurement, PairedScale } from '../../core/types';
import { canPlanDiet } from '../../core/plan/energia';
import { num } from '../../core/util';
import { claudeHost, env, keptData } from '../../plataforma/ambiente';
import { AvisoBluefy, faltaBluefy } from '../AvisoBluefy';
import { update } from '../loja';
import { avisar, Botao, BotaoIcone, Marcas } from '../pecas';
import { TrenaMeta, useLargura, useSuave } from '../trena';
import { CamposDigitados, lerDigitado, type Digitado } from './Digitar';
import { alturaCm, CamposComida, CamposObjetivo, CamposRotina, CamposSaude, CamposVoce, formVazio, idade, perfilDe, type Form } from './Formulario';
import { Pesagem } from './Pesagem';

interface Rascunho {
  passo: number;
  f: Form;
  digitado: Digitado;
  medida?: Measurement;
  balanca?: PairedScale;
}
const novo = (): Rascunho => ({ passo: 0, f: formVazio, digitado: { peso: '', extras: {} } });
const CHAVE = 'prumo-rascunho';

function lerRascunho(): Rascunho {
  try {
    const hot = keptData<{ rascunho?: Rascunho }>()?.rascunho;
    const raw = hot ?? (JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Rascunho | null);
    if (raw && typeof raw.passo === 'number' && raw.f) return { ...novo(), ...raw, f: { ...formVazio, ...raw.f } };
  } catch {
    // Sem rascunho: começa do zero.
  }
  return novo();
}

type Passo = 'voce' | 'saude' | 'peso' | 'objetivo' | 'rotina' | 'comida';
const TITULO: Record<Passo, string> = {
  voce: 'Sobre você', saude: 'Sua saúde', peso: 'Seu peso hoje', objetivo: 'Seu objetivo', rotina: 'Rotina e treino', comida: 'Comida',
};

/** Avanço no cadastro como ponteiro na fita. */
function FitaPassos({ em, total }: { em: number; total: number }) {
  const [ref, w] = useLargura<HTMLDivElement>();
  const x = useSuave((em / total) * w, 140);
  return (
    <div ref={ref} className="fita-passos" role="img" aria-label={`Passo ${em} de ${total}`}>
      <Marcas />
      <i style={{ transform: `translateX(${x}px)` }} />
    </div>
  );
}

export function Cadastro() {
  const [r, setR] = useState(lerRascunho);
  const [cobrar, setCobrar] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [fonte, setFonte] = useState<Source | null>(null);
  const [digitando, setDigitando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const { f } = r;
  const set = (patch: Partial<Form>) => setR((x) => ({ ...x, f: { ...x.f, ...patch } }));

  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(r)); } catch { /* sem espaço para rascunho */ }
    claudeHost()?.hot?.snapshot?.(() => ({ rascunho: r }));
  }, [r]);
  useEffect(() => { window.scrollTo(0, 0); setCobrar(false); }, [r.passo]);

  const sensivel = f.conditions.includes('transtorno');
  const semDieta = !canPlanDiet(f);
  const semMeta = sensivel || semDieta || f.conditions.includes('gestante');
  const passos: Passo[] = ['voce', 'saude', 'peso', ...(semMeta ? [] : ['objetivo' as const]), 'rotina', ...(semDieta ? [] : ['comida' as const])];
  const passo = passos[Math.min(r.passo, passos.length) - 1];
  const ir = (n: number) => setR((x) => ({ ...x, passo: n }));

  const restaurar = async (file?: File) => {
    const s = file && readBackup(await file.text());
    if (s?.profile) {
      update(() => ({ ...s, demo: false }));
      avisar('Backup restaurado');
    } else avisar('Este arquivo não é um backup do Prumo');
  };

  if (r.passo === 0) {
    return (
      <main className="boas-vindas">
        <div className="miolo">
          <h1>Prumo</h1>
          <p className="chamada">Sua balança, lida direito.</p>
          <p>{env === 'claude' ? 'Digite os números da sua balança' : 'Suba na balança Bluetooth'} e veja quanto do seu peso é gordura e quanto é músculo, o que fazer primeiro, o que comer e como treinar.</p>
          <AvisoBluefy />
          <div className="acoes">
            <Botao onClick={() => ir(1)}>Começar</Botao>
            <Botao tipo="linha" onClick={() => update(() => demoState(new Date()))}>Ver com dados de exemplo</Botao>
          </div>
          <Botao tipo="texto" onClick={() => arquivo.current?.click()}>Já tenho um backup</Botao>
          <input ref={arquivo} type="file" accept=".json,application/json" hidden onChange={(e) => void restaurar(e.target.files?.[0])} />
        </div>
        <TrenaMeta agora={77.4} inicio={82} meta={72} />
      </main>
    );
  }

  const age = idade(f.birth);
  const menor = age !== undefined && age < 18;
  const marcapasso = f.conditions.includes('marcapasso');
  const temBluetooth = !marcapasso && pickSource() !== null;

  const seguir = () => {
    if (passo === 'voce' && (!f.sex || age === undefined || !alturaCm(f.altura))) return setCobrar(true);
    let medida = r.medida;
    if (passo === 'peso' && !medida) {
      const lido = lerDigitado(r.digitado, new Date());
      setErros(lido.erros);
      if (!lido.m) {
        setDigitando(true);
        return;
      }
      medida = lido.m;
    }
    if (passo === 'objetivo' && !f.goal) return setCobrar(true);
    if (r.passo < passos.length) return setR((x) => ({ ...x, medida, passo: x.passo + 1 }));
    const profile = perfilDe(f);
    if (!profile || !medida) return ir(1);
    try { localStorage.removeItem(CHAVE); } catch { /* nada a limpar */ }
    location.hash = 'corpo';
    update((s) => ({ ...s, profile, measurements: [...s.measurements, medida], scale: r.balanca ?? s.scale }));
  };

  const conteudo: Record<Passo, ReactNode> = {
    voce: <CamposVoce f={f} set={set} cobrar={cobrar} />,
    saude: <CamposSaude f={f} set={set} />,
    peso: (
      <>
        {!r.medida && <p className="campo">
          {sensivel ? 'O peso serve só para ajustar as porções. Ele não vai aparecer nas telas.'
            : marcapasso ? 'Com marca-passo ou implante eletrônico, não use a balança de bioimpedância. Pese-se em uma balança comum e digite o número.'
            : temBluetooth ? 'Suba na balança com os pés descalços. O Prumo lê o número sozinho.'
            : env === 'claude' ? 'Aqui dentro do Claude não há acesso ao Bluetooth. Digite o número que aparece no visor da balança.'
            : faltaBluefy() ? 'O Safari não usa Bluetooth. Digite o número que aparece no visor, ou abra este endereço no navegador Bluefy para a leitura ser automática.'
            : 'Este navegador não tem acesso ao Bluetooth. Digite o número que aparece no visor da balança.'}
        </p>}
        {r.medida ? (
          <div className="peso-lido">
            {!sensivel && <p className="visor"><b>{num(r.medida.weightKg)}</b> kg</p>}
            <p className="suave">{r.medida.impedance || r.medida.given?.fatPct ? 'Peso e composição medidos.' : 'Peso guardado. A composição entra na próxima pesagem com os pés descalços.'}</p>
            <Botao tipo="texto" onClick={() => { setR((x) => ({ ...x, medida: undefined, balanca: undefined })); setDigitando(false); }}>Trocar</Botao>
          </div>
        ) : (
          <>
            {temBluetooth && <div className="acoes"><Botao icone="bluetooth" onClick={() => setFonte(pickSource())}>Ler da balança</Botao></div>}
            {!temBluetooth || digitando
              ? <CamposDigitados d={r.digitado} set={(digitado) => setR((x) => ({ ...x, digitado }))} erros={erros} />
              : <Botao tipo="texto" onClick={() => setDigitando(true)}>Prefiro digitar</Botao>}
          </>
        )}
      </>
    ),
    objetivo: (
      <>
        <CamposObjetivo f={f} set={set} medida={r.medida} />
        {cobrar && !f.goal && <p className="erro">Escolha um objetivo.</p>}
      </>
    ),
    rotina: <CamposRotina f={f} set={set} />,
    comida: <CamposComida f={f} set={set} />,
  };

  return (
    <>
      <header className="topo cadastro-topo">
        <div className="miolo">
          <BotaoIcone nome="voltar" rotulo="Voltar" onClick={() => ir(r.passo - 1)} />
          <h1>{TITULO[passo]}</h1>
        </div>
        <FitaPassos em={r.passo} total={passos.length} />
      </header>
      <main className="miolo cadastro">
        <form onSubmit={(e) => { e.preventDefault(); if (!(menor && passo === 'voce')) seguir(); }}>
          {conteudo[passo]}
          {menor && passo === 'voce' ? (
            <div className="caixa tom-atencao aviso-menor" role="alert">
              <h3>O Prumo é para maiores de 18 anos</h3>
              <p>Antes disso o corpo ainda está crescendo, e estas fórmulas e dietas não servem. Peça orientação a pediatra ou nutricionista.</p>
            </div>
          ) : (
            <div className="cadastro-seguir"><Botao submit largo>{r.passo < passos.length ? 'Continuar' : 'Montar meu relatório'}</Botao></div>
          )}
        </form>
      </main>
      {fonte && (
        <Pesagem
          source={fonte} pessoa={{ male: f.sex === 'M', age: age ?? 40, heightCm: alturaCm(f.altura) ?? 170 }} balanca={null} aprendidos={[]} semNumeros={sensivel}
          onPesou={(medida, balanca) => { setR((x) => ({ ...x, medida, balanca })); setFonte(null); }}
          onDigitar={() => { setFonte(null); setDigitando(true); }}
          onClose={() => setFonte(null)}
        />
      )}
    </>
  );
}
