/** Casca do app: carrega os dados, escolhe a tela e abre as folhas. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { pickSource } from '../ble/escolher';
import type { Source } from '../ble/fonte';
import { isIphone } from '../ble/navegador';
import { emptyState, withMeasurement } from '../core/estado';
import { ageOn } from '../core/util';
import type { Measurement, PairedScale } from '../core/types';
import { env } from '../plataforma/ambiente';
import { AcoesContexto, type Aba, type Acoes, type Medida } from './acoes';
import { Icone, type IconName } from './icones';
import { readStore, update, useDerived, useStore } from './loja';
import { Avisos, avisar, Botao, Marcas } from './pecas';
import { Ajustes } from './telas/Ajustes';
import { Ensinar } from './telas/Balanca';
import { Cadastro } from './telas/Cadastro';
import { Conversa } from './telas/Conversa';
import { Corpo, Resumo } from './telas/Corpo';
import { Dieta } from './telas/Dieta';
import { Digitar } from './telas/Digitar';
import { Evolucao, Fita } from './telas/Evolucao';
import { Hoje } from './telas/Hoje';
import { Pesagem } from './telas/Pesagem';
import { Revisao } from './telas/Revisao';
import { Treino } from './telas/Treino';

const ABAS: { id: Aba; nome: string; icone: IconName }[] = [
  { id: 'hoje', nome: 'Hoje', icone: 'hoje' }, { id: 'corpo', nome: 'Corpo', icone: 'corpo' }, { id: 'dieta', nome: 'Dieta', icone: 'dieta' },
  { id: 'treino', nome: 'Treino', icone: 'treino' }, { id: 'evolucao', nome: 'Evolução', icone: 'evolucao' },
];
const abaDaPagina = (): Aba => ABAS.find((a) => `#${a.id}` === location.hash)?.id ?? 'hoje';

type Aberta = 'pesar' | 'digitar' | 'fita' | 'revisao' | 'ajustes' | 'conversa' | 'ensinar' | null;

function Abas({ aba }: { aba: Aba }) {
  return (
    <nav className="abas" aria-label="Seções">
      <ul>
        {ABAS.map((a) => (
          <li key={a.id}>
            <a href={`#${a.id}`} aria-current={a.id === aba ? 'page' : undefined}><Icone nome={a.icone} /><span>{a.nome}</span></a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Espera({ demora }: { demora: boolean }) {
  return (
    <main className="espera" aria-busy="true">
      <h1>Prumo</h1>
      {demora && (
        <div role="status">
          <p>Ainda estou buscando seus dados. Pode ser a conexão.</p>
          <Botao tipo="linha" onClick={() => location.reload()}>Tentar de novo</Botao>
        </div>
      )}
      <Marcas />
    </main>
  );
}

export function App() {
  const { phase, state, where, unsaved } = useStore();
  const d = useDerived();
  const [aba, setAba] = useState(abaDaPagina);
  const [aberta, setAberta] = useState<Aberta>(null);
  const [fonte, setFonte] = useState<Source | null>(null);
  const [medida, setMedida] = useState<Medida>('peso');

  useEffect(() => {
    const mudou = () => setAba(abaDaPagina());
    addEventListener('hashchange', mudou);
    return () => removeEventListener('hashchange', mudou);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [aba]);

  const { profile: p, demo } = state;
  const marcapasso = !!p?.conditions.includes('marcapasso');
  const podeLer = useMemo(() => !marcapasso && (demo || pickSource() !== null), [marcapasso, demo]);

  const acoes = useMemo((): Acoes => {
    const ir = (x: Aba) => { location.hash = x; };
    return {
      podeLer, ir,
      pesar: () => {
        const ultima = readStore().state.measurements.at(-1);
        const s = podeLer ? pickSource(demo ? { weightKg: (ultima?.weightKg ?? 80) - 0.35, impedance: (ultima?.impedance ?? 500) + 2 } : undefined) : null;
        setFonte(s);
        setAberta(s ? 'pesar' : 'digitar');
      },
      digitar: () => setAberta('digitar'),
      fita: () => setAberta('fita'),
      revisao: () => setAberta('revisao'),
      ajustes: () => setAberta('ajustes'),
      conversar: () => setAberta('conversa'),
      comecar: () => { update(() => emptyState()); window.scrollTo(0, 0); },
      verGrafico: (m) => { setMedida(m); ir('evolucao'); },
    };
  }, [podeLer, demo]);

  const fechar = () => setAberta(null);
  const guardar = (m: Measurement, balanca?: PairedScale) =>
    update((s) => ({ ...s, measurements: withMeasurement(s.measurements, m), scale: balanca && !s.demo ? balanca : s.scale }));

  if (phase !== 'pronto') return <Espera demora={phase === 'demorando'} />;
  if (!p) return <><Cadastro /><Avisos /></>;

  const motivo = marcapasso ? 'Com marca-passo ou implante eletrônico, use uma balança comum e digite o número.'
    : podeLer ? undefined
    : env === 'claude' ? 'Dentro do Claude não há acesso ao Bluetooth, então aqui o peso é digitado. Se tiver os outros números do OKOK, eles também entram.'
    : isIphone() ? 'Este navegador não tem acesso ao Bluetooth. Para ler a balança, abra este mesmo endereço no Bluefy.'
    : 'Este navegador não tem acesso ao Bluetooth, então o peso é digitado.';
  const o = d?.overview;
  const pessoa = { male: p.sex === 'M', age: ageOn(p.birth, new Date()), heightCm: p.heightCm };
  const sensivel = p.conditions.includes('transtorno');

  const tela: ReactNode = !d ? (
    <main className="boas-vindas">
      <div className="miolo">
        <h1>Prumo</h1>
        <p className="chamada">Falta a primeira pesagem.</p>
        <p>Seu perfil está pronto. Com um peso, o Prumo monta o relatório, a dieta e o treino.</p>
        <div className="acoes">
          <Botao onClick={acoes.pesar}>{podeLer ? 'Pesar agora' : 'Digitar o peso'}</Botao>
          <Botao tipo="linha" onClick={acoes.ajustes}>Ajustes</Botao>
        </div>
      </div>
      <Marcas />
    </main>
  ) : aba === 'corpo' ? <Corpo d={d} />
    : aba === 'dieta' ? <Dieta d={d} />
    : aba === 'treino' ? <Treino d={d} />
    : aba === 'evolucao' ? <Evolucao d={d} medida={medida} onMedida={setMedida} />
    : <Hoje d={d} />;

  return (
    <AcoesContexto value={acoes}>
      {(unsaved || (where === 'memoria' && !demo)) && (
        <div className="faixa-aviso" role="alert">
          <div className="miolo">
            <p>{unsaved ? 'Não consegui salvar a última mudança. Ela continua nesta tela.' : 'Este navegador não deixa guardar dados. Salve uma cópia em Ajustes antes de sair.'}</p>
            {unsaved && <Botao tipo="texto" onClick={() => update((s) => ({ ...s }))}>Tentar de novo</Botao>}
          </div>
        </div>
      )}
      {tela}
      {d && <Abas aba={aba} />}

      {aberta === 'pesar' && fonte && (
        <Pesagem
          source={fonte} pessoa={pessoa} anterior={o?.latest} balanca={demo ? null : state.scale} aprendidos={state.learned} semNumeros={sensivel}
          onPesou={guardar}
          resumo={o && ((refazer) => <Resumo o={o} onRefazer={refazer} onClose={fechar} onRelatorio={() => { fechar(); acoes.ir('corpo'); }} />)}
          onDigitar={() => setAberta('digitar')}
          onEnsinar={demo ? undefined : () => setAberta('ensinar')}
          onClose={fechar}
        />
      )}
      {aberta === 'digitar' && <Digitar motivo={motivo} onClose={fechar} onSalvar={(m) => { guardar(m); fechar(); avisar('Peso guardado'); }} />}
      {aberta === 'fita' && <Fita onClose={fechar} />}
      {aberta === 'revisao' && d && <Revisao d={d} onClose={fechar} />}
      {aberta === 'conversa' && d && <Conversa d={d} onClose={fechar} />}
      {aberta === 'ensinar' && <Ensinar onClose={fechar} onTestar={acoes.pesar} />}
      {aberta === 'ajustes' && <Ajustes onClose={fechar} onPesar={acoes.pesar} />}
      <Avisos />
    </AcoesContexto>
  );
}
