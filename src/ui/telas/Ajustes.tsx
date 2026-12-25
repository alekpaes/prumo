/** Perfil, balança, lembrete, dados e explicações. */
import { useRef, useState, type ReactNode } from 'react';
import { pickSource } from '../../ble/escolher';
import { emptyState, mergeMeasurements } from '../../core/estado';
import { backupText, csvText, readBackup, readCsv } from '../../core/io/arquivos';
import { CONDITION_LABEL, DIET_LABEL, GOAL_LABEL } from '../../core/io/texto';
import { canPlanDiet, planBlock } from '../../core/plan/energia';
import type { AppState, Measurement } from '../../core/types';
import { ageOn, dayKey, fullDate, list, num } from '../../core/util';
import { env } from '../../plataforma/ambiente';
import { hasReminder, setReminder } from '../../plataforma/aparelho';
import { saveFile } from '../../plataforma/sair';
import { Icone } from '../icones';
import { readStore, update, useStore } from '../loja';
import { Abre, avisar, Botao, Campo, Folha, Interruptor } from '../pecas';
import { Diagnostico, Ensinar, PROTOCOLO } from './Balanca';
import { CamposComida, CamposObjetivo, CamposRotina, CamposSaude, CamposVoce, formDe, idade, perfilDe, type Form } from './Formulario';

type Grupo = 'voce' | 'saude' | 'objetivo' | 'rotina' | 'comida';
const GRUPO: Record<Grupo, string> = { voce: 'Sobre você', saude: 'Saúde', objetivo: 'Objetivo', rotina: 'Rotina e treino', comida: 'Comida' };

function Editar({ grupo, onClose }: { grupo: Grupo; onClose: () => void }) {
  const { state } = useStore();
  const [f, setF] = useState<Form>(() => formDe(state.profile!));
  const [cobrar, setCobrar] = useState(false);
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const menor = (idade(f.birth) ?? 18) < 18;
  const salvar = () => {
    const profile = perfilDe(f);
    if (!profile || menor) return setCobrar(true);
    update((s) => ({ ...s, profile }));
    avisar('Plano atualizado');
    onClose();
  };
  const campos: Record<Grupo, ReactNode> = {
    voce: <CamposVoce f={f} set={set} cobrar={cobrar} />, saude: <CamposSaude f={f} set={set} />,
    objetivo: <CamposObjetivo f={f} set={set} medida={[...state.measurements].sort((a, b) => a.at.localeCompare(b.at)).at(-1)} />,
    rotina: <CamposRotina f={f} set={set} />, comida: <CamposComida f={f} set={set} />,
  };
  return (
    <Folha titulo={GRUPO[grupo]} onClose={onClose} rodape={<Botao largo onClick={salvar}>Guardar</Botao>}>
      {campos[grupo]}
      {cobrar && menor && <p className="erro">O Prumo é para maiores de 18 anos.</p>}
    </Folha>
  );
}

const intervalo = (ms: Measurement[]): string => {
  const d = ms.map((m) => Date.parse(m.at)).sort((a, b) => a - b);
  return `${ms.length} ${ms.length === 1 ? 'pesagem' : 'pesagens'}${ms.length ? `, de ${fullDate(new Date(d[0]))} a ${fullDate(new Date(d.at(-1)!))}` : ''}`;
};

/** Backup do Prumo ou planilha de outro app, por arquivo ou texto colado. */
export function Importar({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [achado, setAchado] = useState<{ medidas: Measurement[]; puladas: number; estado?: AppState } | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  const ler = (t: string) => {
    const estado = readBackup(t);
    if (estado) {
      setErro('');
      return setAchado({ medidas: estado.measurements, puladas: 0, estado });
    }
    const r = readCsv(t);
    setErro(r.error ?? '');
    setAchado(r.error ? null : { medidas: r.measurements, puladas: r.skipped });
  };
  const somar = () => {
    if (!achado) return;
    const { all, added } = mergeMeasurements(state.measurements, achado.medidas);
    const datas = new Set(state.tapes.map((t) => t.date));
    update((s) => ({ ...s, measurements: all, tapes: [...s.tapes, ...(achado.estado?.tapes ?? []).filter((t) => !datas.has(t.date))] }));
    avisar(added ? `${added} ${added === 1 ? 'pesagem nova' : 'pesagens novas'}` : 'Nada novo: essas pesagens já estavam aqui');
    onClose();
  };
  const trocar = () => {
    update(() => ({ ...achado!.estado!, demo: false }));
    avisar('Backup restaurado');
    onClose();
  };

  return (
    <Folha titulo="Importar" onClose={onClose}>
      {achado ? (
        <div className="pilha">
          <p><strong>{achado.estado ? 'Backup do Prumo' : 'Planilha'}: {intervalo(achado.medidas)}.</strong></p>
          {achado.puladas > 0 && <p className="ajuda">{achado.puladas} {achado.puladas === 1 ? 'linha ficou' : 'linhas ficaram'} de fora por não {achado.puladas === 1 ? 'ter' : 'terem'} data e peso válidos.</p>}
          <Botao largo onClick={somar}>Somar às minhas pesagens</Botao>
          {achado.estado?.profile && <Botao largo tipo="linha" onClick={trocar}>Trocar tudo pelo backup</Botao>}
          <Botao tipo="texto" onClick={() => setAchado(null)}>Voltar</Botao>
        </div>
      ) : (
        <div className="pilha">
          <p>Aceita o backup do Prumo ou uma planilha com data e peso. Gordura, água, músculo e visceral entram se houver colunas.</p>
          <Botao largo onClick={() => arquivo.current?.click()}>Escolher arquivo</Botao>
          <input ref={arquivo} type="file" accept=".json,.csv,.txt,.tsv,application/json,text/csv,text/plain" hidden onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void x.text().then(ler); }} />
          <div className="campo">
            <label htmlFor="colar">Ou cole aqui</label>
            <textarea id="colar" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'Data;Peso (kg);Gordura (%)\n25/12/2026 07:10;82,4;24,1'} />
          </div>
          {erro && <p className="erro">{erro}</p>}
          <Botao largo tipo="linha" disabled={!texto.trim()} onClick={() => ler(texto)}>Ler o texto</Botao>
          <p className="ajuda">Vindo do OKOK? Mande capturas de tela do seu histórico para o Claude e peça uma lista com Data;Peso (kg);Gordura (%). Depois cole aqui.</p>
        </div>
      )}
    </Folha>
  );
}

const ONDE = {
  aparelho: 'Tudo fica só neste iPhone. Apagar o app apaga os dados, então salve uma cópia de vez em quando.',
  conta: 'Tudo fica guardado nesta página, na sua conta do Claude, e aparece em qualquer aparelho em que você entrar.',
  navegador: 'Tudo fica só neste navegador. Limpar os dados do navegador apaga o histórico, então salve uma cópia de vez em quando.',
  memoria: 'Este navegador não deixa guardar dados. Salve uma cópia antes de sair.',
};

type Aberto = Grupo | 'importar' | 'diagnostico' | 'ensinar' | null;

function Linha({ titulo, detalhe, onClick }: { titulo: string; detalhe?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="linha-botao ajuste" onClick={onClick}>
        <span><strong>{titulo}</strong>{detalhe && <small className="suave">{detalhe}</small>}</span>
        <Icone nome="seguir" tamanho={18} />
      </button>
    </li>
  );
}

export function Ajustes({ onClose, onPesar }: { onClose: () => void; onPesar: () => void }) {
  const { state, where } = useStore();
  const p = state.profile!;
  const [aberto, setAberto] = useState<Aberto>(null);
  const [apagando, setApagando] = useState(false);
  const temBluetooth = pickSource() !== null;
  const { reminder: r } = state;
  const comDieta = canPlanDiet(p);
  const limitado = planBlock(p, ageOn(p.birth, new Date())) !== null;

  const lembrar = async (novo: AppState['reminder']) => {
    update((s) => ({ ...s, reminder: novo }));
    if (!(await setReminder(novo).catch(() => false))) {
      update((s) => ({ ...s, reminder: { ...novo, on: false } }));
      avisar('Autorize as notificações do Prumo nos Ajustes do iPhone');
    }
  };
  const salvar = async (nome: string, texto: string, mime: string) => {
    const x = await saveFile(nome, texto, mime);
    if (x === 'ok') avisar('Arquivo pronto');
    if (x === 'falhou') avisar('Não consegui salvar aqui');
  };
  const hoje = dayKey(new Date());

  return (
    <>
      <Folha titulo="Ajustes" onClose={onClose} cheia>
        <section>
          <h3 className="secao">Você</h3>
          <ul className="lista">
            <Linha titulo="Sobre você" detalhe={`${p.name ? `${p.name}, ` : ''}${ageOn(p.birth, new Date())} anos, ${num(p.heightCm, 0)} cm`} onClick={() => setAberto('voce')} />
            {comDieta && !limitado && <Linha titulo="Objetivo" detalhe={GOAL_LABEL[p.goal]} onClick={() => setAberto('objetivo')} />}
            <Linha titulo="Rotina e treino" detalhe={p.trainingDays ? `${p.trainingDays} ${p.trainingDays === 1 ? 'dia' : 'dias'} de treino por semana` : 'Sem treino'} onClick={() => setAberto('rotina')} />
            {comDieta && <Linha titulo="Comida" detalhe={`${DIET_LABEL[p.diet]}, ${p.meals} refeições`} onClick={() => setAberto('comida')} />}
            <Linha titulo="Saúde" detalhe={p.conditions.length ? list(p.conditions.map((c) => CONDITION_LABEL[c])) : 'Nada marcado'} onClick={() => setAberto('saude')} />
          </ul>
        </section>

        <section>
          <h3 className="secao">Balança</h3>
          {temBluetooth ? (
            <>
              <p>{state.scale ? `Reconhecida: ${state.scale.name ? `${state.scale.name}, ` : ''}${PROTOCOLO[state.scale.protocol] ?? 'Bluetooth'}.` : 'Nenhuma ainda. Ela é reconhecida na primeira pesagem.'}</p>
              <ul className="lista">
                {state.scale && <Linha titulo="Trocar de balança" detalhe="Esquece a atual e reconhece outra na próxima pesagem" onClick={() => { update((s) => ({ ...s, scale: null })); avisar('Na próxima pesagem o Prumo procura de novo'); }} />}
                <Linha titulo="Diagnóstico do Bluetooth" detalhe="Mostra o que os aparelhos por perto transmitem" onClick={() => setAberto('diagnostico')} />
                <Linha titulo="Ensinar minha balança" detalhe="Para modelos que o Prumo não reconhece" onClick={() => setAberto('ensinar')} />
              </ul>
            </>
          ) : (
            <p>{env === 'claude' ? 'Dentro do Claude não há acesso ao Bluetooth: aqui o peso é digitado. A leitura direta da balança funciona no app instalado ou no navegador Bluefy.' : 'Este navegador não tem acesso ao Bluetooth. No iPhone, abra este mesmo endereço no navegador Bluefy.'}</p>
          )}
        </section>

        {hasReminder && (
          <section>
            <h3 className="secao">Lembrete</h3>
            <Interruptor rotulo="Lembrar de pesar" detalhe="Todos os dias, no horário que você escolher" ligado={r.on} onChange={(on) => void lembrar({ ...r, on })} />
            {r.on && <Campo rotulo="Horário" type="time" valor={`${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`} onChange={(v) => { const [hour, minute] = v.split(':').map(Number); if (Number.isFinite(hour) && Number.isFinite(minute)) void lembrar({ on: true, hour, minute }); }} />}
          </section>
        )}

        <section>
          <h3 className="secao">Seus dados</h3>
          <p>{state.demo ? 'Você está vendo dados de exemplo. Nada disso é guardado.' : ONDE[where]}</p>
          <ul className="lista">
            <Linha titulo="Salvar cópia de segurança" detalhe="Um arquivo com tudo, para guardar ou levar a outro aparelho" onClick={() => void salvar(`prumo-backup-${hoje}.json`, backupText(readStore().state, new Date()), 'application/json')} />
            <Linha titulo="Exportar planilha" detalhe="Pesagens em CSV, para abrir no Excel" onClick={() => void salvar(`prumo-pesagens-${hoje}.csv`, csvText(readStore().state), 'text/csv')} />
            {!state.demo && <Linha titulo="Importar histórico ou backup" detalhe="Do Prumo, do OKOK ou de outro app" onClick={() => setAberto('importar')} />}
            <Linha titulo={state.demo ? 'Sair do exemplo' : 'Apagar tudo'} onClick={() => { if (state.demo) { update(() => emptyState()); onClose(); } else setApagando(true); }} />
          </ul>
          {apagando && (
            <div className="caixa pilha">
              <p>Isso apaga perfil, pesagens, cardápio e treinos. Não dá para desfazer.</p>
              <div className="acoes colunas">
                <Botao tipo="perigo" onClick={() => { update(() => emptyState()); try { localStorage.removeItem('prumo-compras'); sessionStorage.clear(); } catch { /* nada guardado */ } onClose(); }}>Apagar tudo</Botao>
                <Botao tipo="linha" onClick={() => setApagando(false)}>Cancelar</Botao>
              </div>
            </div>
          )}
        </section>

        <section>
          <h3 className="secao">Sobre o Prumo</h3>
          <Abre titulo="Como os números são calculados">
            <div className="pilha">
              <p>A balança mede duas coisas: o peso e a impedância, que é a resistência do corpo a uma corrente bem fraca. Gordura, músculo, água e visceral são contas feitas com esses dois números, sua altura, idade e sexo.</p>
              <p>As fórmulas são as de um app para esta família de balanças. O resultado fica perto do OKOK, mas pode não ser idêntico. Compare o Prumo com ele mesmo, semana a semana.</p>
              <p>O gasto de energia usa a equação de Mifflin-St Jeor. As faixas de referência vêm de Gallagher (gordura), ESPEN (massa magra), OMS (IMC) e NICE (cintura).</p>
              <p>Os alimentos vêm da Tabela TACO, da Unicamp, completados com dados do USDA e rótulos.</p>
            </div>
          </Abre>
          <Abre titulo="Privacidade">
            <div className="pilha">
              <p>O Prumo não tem cadastro, anúncios nem servidor próprio, e não envia seus dados para ninguém sozinho.</p>
              <p>Se você usar a análise do Claude, seu relatório vai para a conversa quando você toca para enviar.</p>
            </div>
          </Abre>
          <Abre titulo="Créditos">
            <div className="pilha">
              <p>O formato das balanças foi documentado pelo projeto livre openScale. Fontes Sofia Sans, com licença OFL.</p>
              <p>O Prumo não tem ligação com a OKOK nem com a Chipsea.</p>
            </div>
          </Abre>
          <p className="ajuda margem">O Prumo informa e organiza. Não faz diagnóstico e não substitui consulta.</p>
        </section>
        {aberto === 'importar' && <Importar onClose={() => setAberto(null)} />}
        {aberto === 'diagnostico' && <Diagnostico onClose={() => setAberto(null)} />}
        {aberto === 'ensinar' && <Ensinar onClose={() => setAberto(null)} onTestar={onPesar} />}
        {aberto && aberto in GRUPO && <Editar key={aberto} grupo={aberto as Grupo} onClose={() => setAberto(null)} />}
      </Folha>
    </>
  );
}
